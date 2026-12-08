import { assetUrl } from './assetUrl.ts';
import { createPoseResultCache } from './poseCache.ts';
import { POSE_VISIBILITY_THRESHOLD, type NormalizedPoint } from './poseMetrics.ts';

export type PoseDelegate = 'GPU' | 'CPU';
export type PoseRunningMode = 'IMAGE' | 'VIDEO';
export type PoseExecutionBackend = 'worker' | 'main' | 'preset';

export interface PoseLandmarkerLike {
  detect: (image: unknown) => {
    landmarks?: NormalizedPoint[][];
    worldLandmarks?: NormalizedPoint[][];
  };
  detectForVideo: (
    video: unknown,
    timestampMs: number
  ) => {
    landmarks?: NormalizedPoint[][];
    worldLandmarks?: NormalizedPoint[][];
  };
  close: () => void;
}

export interface PoseDetectionOutput {
  detected: boolean;
  landmarks: NormalizedPoint[];
  worldLandmarks: NormalizedPoint[];
  delegate: PoseDelegate;
  executionBackend?: PoseExecutionBackend;
  fromCache?: boolean;
  inferenceMs: number;
  visibleCount: number;
  avgVisibility: number;
  sourceWidth: number;
  sourceHeight: number;
}

export interface PoseVisionModuleLike {
  FilesetResolver: {
    forVisionTasks: (wasmPath: string) => Promise<unknown>;
  };
  PoseLandmarker: {
    createFromOptions: (
      vision: unknown,
      options: Record<string, unknown>
    ) => Promise<PoseLandmarkerLike>;
  };
}

export interface PoseEngineDeps {
  loadVisionModule?: () => Promise<PoseVisionModuleLike>;
  resolveAsset?: (p: string) => string;
  now?: () => number;
}

const defaultLoadVisionModule = async (): Promise<PoseVisionModuleLike> => {
  return (await import('@mediapipe/tasks-vision')) as unknown as PoseVisionModuleLike;
};

const defaultNow = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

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

function normalizeDim(value: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : 0;
}

export function createPoseEngine(deps?: PoseEngineDeps) {
  const loadVisionModule = deps?.loadVisionModule ?? defaultLoadVisionModule;
  const resolveAsset = deps?.resolveAsset ?? assetUrl;
  const now = deps?.now ?? defaultNow;

  let landmarker: PoseLandmarkerLike | null = null;
  let activeMode: PoseRunningMode | null = null;
  let activeDelegate: PoseDelegate = 'GPU';
  let stickyDelegate: PoseDelegate = 'GPU';
  let pendingInit: Promise<PoseLandmarkerLike> | null = null;
  let pendingMode: PoseRunningMode | null = null;
  let cachedVision: unknown = null;
  let lastTimestampMs = -1;
  let disposeEpoch = 0;

  function closeCurrentLandmarker(): void {
    if (landmarker) {
      try {
        landmarker.close();
      } catch {
        // 忽略底层 WASM 重复释放异常
      }
      landmarker = null;
    }
    activeMode = null;
    lastTimestampMs = -1;
  }

  async function init(mode: PoseRunningMode = 'IMAGE'): Promise<PoseLandmarkerLike> {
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
        // 前序初始化失败或已释放时继续按新模式重新初始化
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
      if (!cachedVision) {
        cachedVision = await visionModule.FilesetResolver.forVisionTasks(
          resolveAsset('mediapipe/wasm')
        );
      }

      if (startEpoch !== disposeEpoch) {
        throw new Error('姿态引擎在初始化完成前已被释放');
      }

      const modelAssetPath = resolveAsset('mediapipe/pose_landmarker_lite.task');
      const delegateOrder: PoseDelegate[] =
        stickyDelegate === 'CPU' ? ['CPU'] : ['GPU', 'CPU'];

      let lastError: unknown = null;
      for (const delegate of delegateOrder) {
        if (startEpoch !== disposeEpoch) {
          lastError = new Error('姿态引擎在初始化完成前已被释放');
          break;
        }
        try {
          const instance = await visionModule.PoseLandmarker.createFromOptions(cachedVision, {
            baseOptions: {
              modelAssetPath,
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
              // 已在初始化期间释放
            }
            lastError = new Error('姿态引擎在初始化完成前已被释放');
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
          if (startEpoch !== disposeEpoch) {
            break;
          }
        }
      }

      throw lastError instanceof Error
        ? lastError
        : new Error('MediaPipe 姿态模型初始化失败');
    })().finally(() => {
      if (pendingInit === currentPromise) {
        pendingInit = null;
        pendingMode = null;
      }
    });

    pendingInit = currentPromise;
    return currentPromise;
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
      executionBackend: 'main',
      fromCache: false,
      inferenceMs: safeInferenceMs,
      visibleCount,
      avgVisibility,
      sourceWidth: normalizeDim(sourceWidth),
      sourceHeight: normalizeDim(sourceHeight),
    };
  }

  async function detectImage(
    image: unknown,
    width: number,
    height: number
  ): Promise<PoseDetectionOutput> {
    const instance = await init('IMAGE');
    const t0 = now();
    const raw = instance.detect(image);
    const t1 = now();
    return buildDetectionOutput(raw, t1 - t0, width, height);
  }

  async function detectVideoFrame(
    video: unknown,
    timestampMs: number,
    width: number,
    height: number
  ): Promise<PoseDetectionOutput> {
    const instance = await init('VIDEO');
    const candidateTs =
      typeof timestampMs === 'number' && Number.isFinite(timestampMs)
        ? Math.floor(timestampMs)
        : lastTimestampMs + 1;
    const monotonicTs = candidateTs <= lastTimestampMs ? lastTimestampMs + 1 : candidateTs;
    lastTimestampMs = monotonicTs;

    const t0 = now();
    const raw = instance.detectForVideo(video, monotonicTs);
    const t1 = now();
    return buildDetectionOutput(raw, t1 - t0, width, height);
  }

  function getActiveDelegate(): PoseDelegate {
    return activeDelegate;
  }

  function dispose(): void {
    disposeEpoch += 1;
    pendingInit = null;
    pendingMode = null;
    closeCurrentLandmarker();
  }

  return {
    init,
    detectImage,
    detectVideoFrame,
    getActiveDelegate,
    dispose,
  };
}

interface WorkerAckMessage {
  id: number;
  ok: boolean;
  type: string;
  delegate?: PoseDelegate;
  output?: PoseDetectionOutput;
  error?: string;
}

function resolveAbsoluteAssetUrl(relPath: string): string {
  const rel = assetUrl(relPath);
  if (typeof window !== 'undefined' && window.location?.href) {
    try {
      return new URL(rel, window.location.href).href;
    } catch {
      return rel;
    }
  }
  return rel;
}

function canUsePoseWorker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof createImageBitmap === 'function'
  );
}

/**
 * 加速版姿态引擎：
 * - 支持 Web Worker + ImageBitmap 零拷贝推理，初始化与帧推理不阻塞 UI 线程
 * - 若宿主环境或浏览器不支持 Worker / Offscreen，自动静默回退并锁定主线程引擎
 * - 集成 16 槽 LRU 结果缓存与幂等后台预热（prewarm）
 */
export function createAcceleratedPoseEngine() {
  const mainFallback = createPoseEngine();
  const imageCache = createPoseResultCache<PoseDetectionOutput>(16);

  let worker: Worker | null = null;
  let workerDisabled = !canUsePoseWorker();
  let workerDelegate: PoseDelegate = 'GPU';
  let nextReqId = 1;
  let prewarmPromise: Promise<void> | null = null;
  let workerPendingMode: PoseRunningMode | null = null;
  let workerActiveMode: PoseRunningMode | null = null;
  let workerInitPromise: Promise<PoseDelegate> | null = null;

  const inflight = new Map<
    number,
    {
      resolve: (msg: WorkerAckMessage) => void;
      reject: (err: Error) => void;
    }
  >();

  function teardownWorker(disablePermanently: boolean): void {
    if (worker) {
      try {
        worker.terminate();
      } catch {
        // 忽略 Worker 终止异常
      }
      worker = null;
    }
    workerActiveMode = null;
    workerPendingMode = null;
    workerInitPromise = null;
    if (disablePermanently) {
      workerDisabled = true;
    }
    for (const [id, pending] of inflight.entries()) {
      inflight.delete(id);
      pending.reject(new Error('Pose Worker 已重置'));
    }
  }

  function ensureWorker(): Worker {
    if (workerDisabled) {
      throw new Error('Worker 已禁用，使用主线程推理');
    }
    if (worker) {
      return worker;
    }
    const w = new Worker(new URL('../workers/pose.worker.ts', import.meta.url), {
      type: 'module',
    });
    w.addEventListener('message', (event: MessageEvent<WorkerAckMessage>) => {
      const msg = event.data;
      if (!msg || typeof msg.id !== 'number') return;
      const entry = inflight.get(msg.id);
      if (!entry) return;
      inflight.delete(msg.id);
      if (msg.delegate) {
        workerDelegate = msg.delegate;
      }
      if (msg.ok) {
        entry.resolve(msg);
      } else {
        entry.reject(new Error(msg.error || 'Worker 姿态推理失败'));
      }
    });
    w.addEventListener('error', () => {
      teardownWorker(true);
    });
    worker = w;
    return w;
  }

  function postWorkerRequest(
    payload: Record<string, unknown>,
    transfer: Transferable[] = []
  ): Promise<WorkerAckMessage> {
    const w = ensureWorker();
    const id = nextReqId++;
    return new Promise<WorkerAckMessage>((resolve, reject) => {
      inflight.set(id, { resolve, reject });
      try {
        w.postMessage({ ...payload, id }, transfer);
      } catch (err) {
        inflight.delete(id);
        reject(err instanceof Error ? err : new Error('Worker 消息发送失败'));
      }
    });
  }

  async function initWorker(mode: PoseRunningMode): Promise<PoseDelegate> {
    if (workerActiveMode === mode && worker && !workerDisabled) {
      return workerDelegate;
    }
    while (workerInitPromise) {
      if (workerPendingMode === mode) {
        return workerInitPromise;
      }
      try {
        await workerInitPromise;
      } catch {
        // 等待前序完成后重建
      }
      if (workerActiveMode === mode && worker && !workerDisabled) {
        return workerDelegate;
      }
    }

    workerPendingMode = mode;
    const p = (async () => {
      const res = await postWorkerRequest({
        type: 'init',
        mode,
        wasmUrl: resolveAbsoluteAssetUrl('mediapipe/wasm'),
        modelUrl: resolveAbsoluteAssetUrl('mediapipe/pose_landmarker_lite.task'),
      });
      workerActiveMode = mode;
      return res.delegate || workerDelegate;
    })().finally(() => {
      if (workerInitPromise === p) {
        workerInitPromise = null;
        workerPendingMode = null;
      }
    });
    workerInitPromise = p;
    return p;
  }

  async function init(mode: PoseRunningMode = 'IMAGE'): Promise<unknown> {
    if (!workerDisabled) {
      try {
        return await initWorker(mode);
      } catch {
        teardownWorker(true);
      }
    }
    return mainFallback.init(mode);
  }

  async function detectImage(
    image: unknown,
    width: number,
    height: number
  ): Promise<PoseDetectionOutput> {
    if (!workerDisabled) {
      try {
        await initWorker('IMAGE');
        const bitmap = await createImageBitmap(image as ImageBitmapSource);
        try {
          const res = await postWorkerRequest(
            {
              type: 'detectImage',
              bitmap,
              width,
              height,
              wasmUrl: resolveAbsoluteAssetUrl('mediapipe/wasm'),
              modelUrl: resolveAbsoluteAssetUrl('mediapipe/pose_landmarker_lite.task'),
            },
            [bitmap]
          );
          if (res.output) {
            return {
              ...res.output,
              executionBackend: 'worker',
              fromCache: false,
            };
          }
        } catch {
          try {
            bitmap.close();
          } catch {
            // 忽略已转移或已关闭的 bitmap
          }
          throw new Error('Worker 单图推理失败');
        }
      } catch {
        teardownWorker(true);
      }
    }

    const fallback = await mainFallback.detectImage(image, width, height);
    return {
      ...fallback,
      executionBackend: 'main',
      fromCache: false,
    };
  }

  async function detectImageCached(
    cacheKey: string,
    image: unknown,
    width: number,
    height: number
  ): Promise<PoseDetectionOutput> {
    const cleanKey = cacheKey.trim();
    if (cleanKey) {
      const cached = imageCache.get(cleanKey);
      if (cached) {
        return {
          ...cached,
          inferenceMs: 0,
          fromCache: true,
        };
      }
    }

    const result = await detectImage(image, width, height);
    if (cleanKey && result.detected) {
      imageCache.set(cleanKey, {
        ...result,
        fromCache: false,
      });
    }
    return result;
  }

  async function detectVideoFrame(
    video: unknown,
    timestampMs: number,
    width: number,
    height: number
  ): Promise<PoseDetectionOutput> {
    if (!workerDisabled) {
      try {
        await initWorker('VIDEO');
        const bitmap = await createImageBitmap(video as ImageBitmapSource);
        try {
          const res = await postWorkerRequest(
            {
              type: 'detectVideo',
              bitmap,
              timestampMs,
              width,
              height,
              wasmUrl: resolveAbsoluteAssetUrl('mediapipe/wasm'),
              modelUrl: resolveAbsoluteAssetUrl('mediapipe/pose_landmarker_lite.task'),
            },
            [bitmap]
          );
          if (res.output) {
            return {
              ...res.output,
              executionBackend: 'worker',
              fromCache: false,
            };
          }
        } catch {
          try {
            bitmap.close();
          } catch {
            // 忽略已转移或已关闭的 bitmap
          }
          throw new Error('Worker 视频帧推理失败');
        }
      } catch {
        teardownWorker(true);
      }
    }

    const fallback = await mainFallback.detectVideoFrame(video, timestampMs, width, height);
    return {
      ...fallback,
      executionBackend: 'main',
      fromCache: false,
    };
  }

  function prewarm(mode: PoseRunningMode = 'IMAGE'): void {
    if (prewarmPromise) return;
    prewarmPromise = init(mode)
      .then(() => undefined)
      .catch(() => {
        prewarmPromise = null;
      });
  }

  function getActiveDelegate(): PoseDelegate {
    return workerDisabled ? mainFallback.getActiveDelegate() : workerDelegate;
  }

  function getExecutionBackend(): 'worker' | 'main' {
    return workerDisabled ? 'main' : 'worker';
  }

  function dispose(): void {
    prewarmPromise = null;
    if (worker) {
      try {
        worker.postMessage({ id: nextReqId++, type: 'dispose' });
      } catch {
        // 忽略释放异常
      }
      teardownWorker(false);
    }
    mainFallback.dispose();
  }

  return {
    init,
    detectImage,
    detectImageCached,
    detectVideoFrame,
    prewarm,
    getActiveDelegate,
    getExecutionBackend,
    dispose,
  };
}

export const poseEngine = createAcceleratedPoseEngine();
