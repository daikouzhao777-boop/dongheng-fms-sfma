import { POSE_VISIBILITY_THRESHOLD, type NormalizedPoint } from '../lib/poseMetrics.ts';
import type {
  PoseDelegate,
  PoseDetectionOutput,
  PoseLandmarkerLike,
  PoseRunningMode,
  PoseVisionModuleLike,
} from '../lib/poseEngine.ts';

type WorkerRequest =
  | {
      id: number;
      type: 'init';
      mode: PoseRunningMode;
      wasmUrl: string;
      modelUrl: string;
    }
  | {
      id: number;
      type: 'detectImage';
      bitmap: ImageBitmap;
      width: number;
      height: number;
      wasmUrl: string;
      modelUrl: string;
    }
  | {
      id: number;
      type: 'detectVideo';
      bitmap: ImageBitmap;
      timestampMs: number;
      width: number;
      height: number;
      wasmUrl: string;
      modelUrl: string;
    }
  | {
      id: number;
      type: 'dispose';
    };

type WorkerResponse =
  | {
      id: number;
      ok: true;
      type: WorkerRequest['type'];
      delegate: PoseDelegate;
      output?: PoseDetectionOutput;
    }
  | {
      id: number;
      ok: false;
      type: WorkerRequest['type'];
      error: string;
    };

let visionModulePromise: Promise<PoseVisionModuleLike> | null = null;
let landmarker: PoseLandmarkerLike | null = null;
let activeMode: PoseRunningMode | null = null;
let activeDelegate: PoseDelegate = 'GPU';
let stickyDelegate: PoseDelegate = 'GPU';
let cachedVision: unknown = null;
let cachedWasmUrl = '';
let lastTimestampMs = -1;
let pendingInit: Promise<PoseLandmarkerLike> | null = null;
let pendingMode: PoseRunningMode | null = null;
let disposeEpoch = 0;

function now(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function normalizeDim(value: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : 0;
}

function summarizeLandmarks(landmarks: NormalizedPoint[]): {
  visibleCount: number;
  avgVisibility: number;
} {
  let visibleCount = 0;
  let visibilitySum = 0;
  let finiteCount = 0;

  for (const pt of landmarks) {
    if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
      finiteCount += 1;
      const rawVis =
        typeof pt.visibility === 'number' && Number.isFinite(pt.visibility) ? pt.visibility : 1;
      const clampedVis = Math.max(0, Math.min(1, rawVis));
      visibilitySum += clampedVis;
      if (clampedVis >= POSE_VISIBILITY_THRESHOLD) {
        visibleCount += 1;
      }
    }
  }

  const avgVisibility =
    finiteCount > 0 ? Math.round((visibilitySum / finiteCount) * 100) / 100 : 0;

  return { visibleCount, avgVisibility };
}

function buildDetectionOutput(
  raw: { landmarks?: NormalizedPoint[][]; worldLandmarks?: NormalizedPoint[][] } | null | undefined,
  inferenceMs: number,
  sourceWidth: number,
  sourceHeight: number
): PoseDetectionOutput {
  const landmarks = Array.isArray(raw?.landmarks?.[0]) ? raw.landmarks[0] : [];
  const worldLandmarks = Array.isArray(raw?.worldLandmarks?.[0]) ? raw.worldLandmarks[0] : [];
  const { visibleCount, avgVisibility } = summarizeLandmarks(landmarks);
  const safeInferenceMs =
    typeof inferenceMs === 'number' && Number.isFinite(inferenceMs)
      ? Math.max(0, Math.round(inferenceMs * 10) / 10)
      : 0;

  return {
    detected: landmarks.length > 0,
    landmarks,
    worldLandmarks,
    delegate: activeDelegate,
    executionBackend: 'worker',
    fromCache: false,
    inferenceMs: safeInferenceMs,
    visibleCount,
    avgVisibility,
    sourceWidth: normalizeDim(sourceWidth),
    sourceHeight: normalizeDim(sourceHeight),
  };
}

function closeCurrentLandmarker(): void {
  if (landmarker) {
    try {
      landmarker.close();
    } catch {
      // 忽略底层 WASM 重复释放
    }
    landmarker = null;
  }
  activeMode = null;
  lastTimestampMs = -1;
}

async function loadVisionModule(): Promise<PoseVisionModuleLike> {
  if (!visionModulePromise) {
    visionModulePromise = import('@mediapipe/tasks-vision') as unknown as Promise<PoseVisionModuleLike>;
  }
  return visionModulePromise;
}

async function resolveVisionFileset(
  visionModule: PoseVisionModuleLike,
  wasmUrl: string
): Promise<unknown> {
  const cleanUrl = wasmUrl.replace(/\/+$/, '');
  if (cachedVision && cachedWasmUrl === cleanUrl) {
    return cachedVision;
  }
  try {
    cachedVision = await visionModule.FilesetResolver.forVisionTasks(cleanUrl);
    cachedWasmUrl = cleanUrl;
    return cachedVision;
  } catch {
    // 兼容 ESM Module Worker 无法使用 classic importScripts 的兜底描述符
    cachedVision = {
      wasmLoaderPath: `${cleanUrl}/vision_wasm_module_internal.js`,
      wasmBinaryPath: `${cleanUrl}/vision_wasm_module_internal.wasm`,
    };
    cachedWasmUrl = cleanUrl;
    return cachedVision;
  }
}

async function ensureLandmarker(
  mode: PoseRunningMode,
  wasmUrl: string,
  modelUrl: string
): Promise<PoseLandmarkerLike> {
  if (landmarker && activeMode === mode) {
    return landmarker;
  }

  while (pendingInit) {
    if (pendingMode === mode) {
      return pendingInit;
    }
    try {
      await pendingInit;
    } catch {
      // 等待前序模式完成后重建
    }
    if (landmarker && activeMode === mode) {
      return landmarker;
    }
  }

  const startEpoch = disposeEpoch;
  if (landmarker && activeMode !== mode) {
    closeCurrentLandmarker();
  }

  pendingMode = mode;
  const currentPromise = (async () => {
    const visionModule = await loadVisionModule();
    const vision = await resolveVisionFileset(visionModule, wasmUrl);

    if (startEpoch !== disposeEpoch) {
      throw new Error('Worker 姿态引擎在初始化完成前已被释放');
    }

    const delegateOrder: PoseDelegate[] =
      stickyDelegate === 'CPU' ? ['CPU'] : ['GPU', 'CPU'];

    let lastError: unknown = null;
    for (const delegate of delegateOrder) {
      if (startEpoch !== disposeEpoch) {
        lastError = new Error('Worker 姿态引擎在初始化完成前已被释放');
        break;
      }
      try {
        const instance = await visionModule.PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: modelUrl,
            delegate,
          },
          runningMode: mode,
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });

        if (startEpoch !== disposeEpoch) {
          try {
            instance.close();
          } catch {
            // 已释放
          }
          lastError = new Error('Worker 姿态引擎在初始化完成前已被释放');
          break;
        }

        landmarker = instance;
        activeMode = mode;
        activeDelegate = delegate;
        if (delegate === 'CPU') {
          stickyDelegate = 'CPU';
        }
        return instance;
      } catch (err) {
        lastError = err;
        // 若 ESM Fileset 校验失败则清空缓存允许后续兜底描述或主线程接管
        cachedVision = null;
        cachedWasmUrl = '';
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error('Worker MediaPipe 姿态模型初始化失败');
  })().finally(() => {
    if (pendingInit === currentPromise) {
      pendingInit = null;
      pendingMode = null;
    }
  });

  pendingInit = currentPromise;
  return currentPromise;
}

self.addEventListener('message', async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (!msg) return;

  const post = (payload: WorkerResponse) => {
    self.postMessage(payload);
  };

  try {
    if (msg.type === 'dispose') {
      disposeEpoch += 1;
      pendingInit = null;
      pendingMode = null;
      closeCurrentLandmarker();
      post({ id: msg.id, ok: true, type: 'dispose', delegate: activeDelegate });
      return;
    }

    if (msg.type === 'init') {
      await ensureLandmarker(msg.mode, msg.wasmUrl, msg.modelUrl);
      post({ id: msg.id, ok: true, type: 'init', delegate: activeDelegate });
      return;
    }

    if (msg.type === 'detectImage') {
      try {
        const instance = await ensureLandmarker('IMAGE', msg.wasmUrl, msg.modelUrl);
        const t0 = now();
        const raw = instance.detect(msg.bitmap);
        const t1 = now();
        const output = buildDetectionOutput(raw, t1 - t0, msg.width, msg.height);
        post({
          id: msg.id,
          ok: true,
          type: 'detectImage',
          delegate: activeDelegate,
          output,
        });
      } finally {
        try {
          msg.bitmap.close();
        } catch {
          // 忽略已释放位图
        }
      }
      return;
    }

    if (msg.type === 'detectVideo') {
      try {
        const instance = await ensureLandmarker('VIDEO', msg.wasmUrl, msg.modelUrl);
        const candidateTs =
          typeof msg.timestampMs === 'number' && Number.isFinite(msg.timestampMs)
            ? Math.floor(msg.timestampMs)
            : lastTimestampMs + 1;
        const monotonicTs = candidateTs <= lastTimestampMs ? lastTimestampMs + 1 : candidateTs;
        lastTimestampMs = monotonicTs;

        const t0 = now();
        const raw = instance.detectForVideo(msg.bitmap, monotonicTs);
        const t1 = now();
        const output = buildDetectionOutput(raw, t1 - t0, msg.width, msg.height);
        post({
          id: msg.id,
          ok: true,
          type: 'detectVideo',
          delegate: activeDelegate,
          output,
        });
      } finally {
        try {
          msg.bitmap.close();
        } catch {
          // 忽略已释放位图
        }
      }
    }
  } catch (err) {
    post({
      id: msg.id,
      ok: false,
      type: msg.type,
      error: err instanceof Error ? err.message : 'Worker 推理异常',
    });
  }
});
