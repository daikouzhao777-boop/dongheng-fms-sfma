import { assetUrl } from './assetUrl.ts';
import { POSE_VISIBILITY_THRESHOLD, type NormalizedPoint } from './poseMetrics.ts';

export type PoseDelegate = 'GPU' | 'CPU';
export type PoseRunningMode = 'IMAGE' | 'VIDEO';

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

export const poseEngine = createPoseEngine();
