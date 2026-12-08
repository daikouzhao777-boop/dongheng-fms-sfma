import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Aperture,
  Camera,
  Check,
  Copy,
  Download,
  Film,
  ImagePlus,
  Layers,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Sparkles,
  SwitchCamera,
  Video,
} from 'lucide-react';
import { POSE_SAMPLES, getPoseSampleUrl, type PoseSampleItem } from '../data/poseSamples';
import { HERO_DEEP_SQUAT_IMAGE_PATH, HERO_DEEP_SQUAT_PRESET } from '../data/poseHeroPreset';
import { assetUrl } from '../lib/assetUrl';
import { poseEngine, type PoseDetectionOutput, type PoseRunningMode } from '../lib/poseEngine';
import { createOneEuroPoseFilter } from '../lib/poseFilter';
import {
  POSE_DISCLAIMER_ZH,
  POSE_PRESETS,
  POSE_PRESET_MAP,
  analyzePoseMetrics,
  type PoseAnalysisReport,
  type PoseMetricResult,
  type PosePresetId,
} from '../lib/poseMetrics';
import {
  DEFAULT_POSE_OVERLAY_OPTIONS,
  computeExportDimensions,
  exportAnnotatedJpeg,
  renderPoseToCanvas,
  type PoseOverlayOptions,
} from '../lib/poseRenderer';
import { BottomSheet } from './BottomSheet';
import { LiveCanvasCurtain } from './LiveCanvasCurtain';
import { usePhonePreview } from './PhonePreviewShell';
import { SlidingSegmentedControl } from './SlidingSegmentedControl';

export interface PoseSavePayload {
  filename: string;
  mimeType: 'image/jpeg';
  dataBase64: string;
  summaryText: string;
  appendNote: boolean;
}

export interface PoseAnalyzerWorkbenchProps {
  mode: 'lab' | 'assessment';
  initialPresetId?: PosePresetId;
  initialSourceUrl?: string | null;
  initialSourceType?: 'image' | 'video';
  defaultSampleUrl?: string | null;
  movementTitle?: string;
  saving?: boolean;
  onSaveAnnotated?: (payload: PoseSavePayload) => Promise<void>;
}

type WorkbenchStatus = 'idle' | 'loading-model' | 'analyzing' | 'ready' | 'live' | 'error';
type ViewMode = 'canvas' | 'curtain';
type InputMode = 'samples' | 'camera' | 'video';

interface VisualSource {
  element: CanvasImageSource | null;
  imageSrc: string | null;
  width: number;
  height: number;
}

const MAX_IMAGE_BYTES = 24 * 1024 * 1024;
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;

const LAYER_TOGGLES: Array<{
  key: 'showSkeleton' | 'showAngles' | 'showReferenceLines' | 'colorByConfidence' | 'showWatermark';
  label: string;
}> = [
  { key: 'showSkeleton', label: '骨骼' },
  { key: 'showAngles', label: '量角器' },
  { key: 'showReferenceLines', label: '基准线' },
  { key: 'colorByConfidence', label: '置信度' },
  { key: 'showWatermark', label: '铭牌' },
];

function inferSourceType(url: string, explicit?: 'image' | 'video'): 'image' | 'video' {
  if (explicit) return explicit;
  if (/^data:video\//i.test(url) || /\.(mp4|webm|mov)(?:$|[?#])/i.test(url)) {
    return 'video';
  }
  return 'image';
}

function formatSeconds(sec: number): string {
  const safe = typeof sec === 'number' && Number.isFinite(sec) && sec >= 0 ? sec : 0;
  return `${safe.toFixed(1).padStart(4, '0')}s`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('画面解码失败，请确认图片格式是否受支持'));
    img.src = src;
  });
}

function createExportCanvasFromSource(
  source: VisualSource,
  detection: PoseDetectionOutput,
  report: PoseAnalysisReport,
  overlayOptions: PoseOverlayOptions
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  renderPoseToCanvas(
    canvas,
    source.element,
    source.width,
    source.height,
    detection,
    report,
    {
      ...overlayOptions,
      transparentBackdrop: false,
      revealProgress: 1,
    }
  );
  return canvas;
}

const MetricDialCard: React.FC<{ metric: PoseMetricResult }> = ({ metric }) => {
  const radius = 22;
  const circumference = Math.PI * radius;
  const ratio =
    metric.valueDeg !== null && Number.isFinite(metric.valueDeg)
      ? Math.max(0.06, Math.min(1, Math.abs(metric.valueDeg) / 180))
      : 0;
  const dashOffset = circumference * (1 - ratio);
  const strokeColor =
    metric.status === 'good'
      ? '#2FD3C5'
      : metric.status === 'attention'
        ? '#F59E0B'
        : '#64748B';

  return (
    <div
      className={`rounded-2xl border p-3 transition ${
        metric.status === 'good'
          ? 'border-[#2fd3c5]/25 bg-[#0a1a1a]'
          : metric.status === 'attention'
            ? 'border-amber-400/35 bg-amber-950/25'
            : 'border-white/10 bg-[#0c1919]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-bold text-slate-100">{metric.label}</span>
            <span
              className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${
                metric.status === 'good'
                  ? 'border-[#2fd3c5]/35 bg-[#2fd3c5]/15 text-[#2FD3C5]'
                  : metric.status === 'attention'
                    ? 'border-amber-400/35 bg-amber-500/15 text-amber-300'
                    : 'border-white/15 bg-white/8 text-slate-400'
              }`}
            >
              {metric.statusLabel}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="tabular-nums text-xl font-extrabold tracking-tight text-white">
              {metric.displayValue}
            </span>
            <span className="truncate text-[10px] text-slate-400">{metric.referenceText}</span>
          </div>
        </div>

        {/* SVG 半圆量角器仪表弧 */}
        <svg viewBox="0 0 56 34" className="h-9 w-14 shrink-0" aria-hidden="true">
          <path
            d="M 6 29 A 22 22 0 0 1 50 29"
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {metric.valueDeg !== null && (
            <path
              d="M 6 29 A 22 22 0 0 1 50 29"
              fill="none"
              stroke={strokeColor}
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 260ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          )}
        </svg>
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300/90">{metric.note}</p>
    </div>
  );
};

export const PoseAnalyzerWorkbench: React.FC<PoseAnalyzerWorkbenchProps> = ({
  mode,
  initialPresetId,
  initialSourceUrl = null,
  initialSourceType,
  defaultSampleUrl = null,
  movementTitle,
  saving = false,
  onSaveAnnotated,
}) => {
  const { isMobileUi } = usePhonePreview();

  const [presetId, setPresetId] = useState<PosePresetId>(initialPresetId ?? 'DEEP_SQUAT');
  const [inputMode, setInputMode] = useState<InputMode>('samples');
  const [status, setStatus] = useState<WorkbenchStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);

  const [sourceType, setSourceType] = useState<'image' | 'video'>('image');
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState<string>('');
  const [sourceDims, setSourceDims] = useState<{ width: number; height: number }>({
    width: 1024,
    height: 1024,
  });

  const [detection, setDetection] = useState<PoseDetectionOutput | null>(null);
  const [visualReady, setVisualReady] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<ViewMode>('canvas');
  const [overlayOptions, setOverlayOptions] = useState<PoseOverlayOptions>({
    ...DEFAULT_POSE_OVERLAY_OPTIONS,
  });

  // 短视频控制状态
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [videoCurrentTime, setVideoCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // 版本 B：实时摄像头状态
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraFps, setCameraFps] = useState<number>(0);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [shutterFlashing, setShutterFlashing] = useState<boolean>(false);

  // 移动端抽屉与交互反馈
  const [mobileDetailOpen, setMobileDetailOpen] = useState<boolean>(false);
  const [appendNote, setAppendNote] = useState<boolean>(true);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const liveOverlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const liveRafRef = useRef<number | null>(null);
  const liveInFlightRef = useRef<boolean>(false);
  const livePoseFilterRef = useRef(createOneEuroPoseFilter());
  const fpsWindowRef = useRef<{ start: number; frames: number }>({ start: 0, frames: 0 });
  const countdownTimerRef = useRef<number | null>(null);
  const shutterTimerRef = useRef<number | null>(null);

  const sourceVisualRef = useRef<VisualSource | null>(null);
  const presetIdRef = useRef<PosePresetId>(presetId);
  const overlayOptionsRef = useRef<PoseOverlayOptions>(overlayOptions);
  const objectUrlRef = useRef<string | null>(null);
  const runIdRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);
  const modelInitializedRef = useRef<boolean>(false);
  const activeEngineModeRef = useRef<PoseRunningMode | null>(null);
  const pendingInitialVideoAnalyzeRef = useRef<boolean>(false);
  const copyTimerRef = useRef<number | null>(null);

  const revokeSourceObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const stopLiveCamera = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownSec(null);
    if (liveRafRef.current !== null) {
      cancelAnimationFrame(liveRafRef.current);
      liveRafRef.current = null;
    }
    liveInFlightRef.current = false;
    if (liveStreamRef.current) {
      for (const track of liveStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // 忽略关闭轨道异常
        }
      }
      liveStreamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraFps(0);
    livePoseFilterRef.current.reset();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        stopLiveCamera();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', onVisibility);
      stopLiveCamera();
      revokeSourceObjectUrl();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (shutterTimerRef.current !== null) {
        window.clearTimeout(shutterTimerRef.current);
      }
    };
  }, [revokeSourceObjectUrl, stopLiveCamera]);

  useEffect(() => {
    presetIdRef.current = presetId;
  }, [presetId]);

  useEffect(() => {
    overlayOptionsRef.current = overlayOptions;
  }, [overlayOptions]);

  useEffect(() => {
    if (initialPresetId) {
      setPresetId(initialPresetId);
    }
  }, [initialPresetId]);

  const activePreset = POSE_PRESET_MAP[presetId] ?? POSE_PRESET_MAP.GENERAL;

  const report = useMemo<PoseAnalysisReport | null>(() => {
    if (!detection) return null;
    const aspect =
      detection.sourceWidth > 0 && detection.sourceHeight > 0
        ? detection.sourceWidth / detection.sourceHeight
        : 1;
    return analyzePoseMetrics(detection.landmarks, detection.worldLandmarks, presetId, aspect);
  }, [detection, presetId]);

  const ensureEngineReady = useCallback(async (engineMode: PoseRunningMode, runId: number) => {
    if (!modelInitializedRef.current || activeEngineModeRef.current !== engineMode) {
      setStatus('loading-model');
      await poseEngine.init(engineMode);
      if (!mountedRef.current || runIdRef.current !== runId) {
        return false;
      }
      modelInitializedRef.current = true;
      activeEngineModeRef.current = engineMode;
    }
    return true;
  }, []);

  const runImageAnalysis = useCallback(
    async (
      url: string,
      label: string,
      options?: { sampleId?: string | null; isObjectUrl?: boolean; cacheKey?: string }
    ) => {
      stopLiveCamera();
      const myRunId = runIdRef.current + 1;
      runIdRef.current = myRunId;

      if (!options?.isObjectUrl) {
        revokeSourceObjectUrl();
      }

      pendingInitialVideoAnalyzeRef.current = false;
      setInputMode('samples');
      setErrorMessage('');
      setActiveSampleId(options?.sampleId ?? null);
      setSourceType('image');
      setSourceUrl(url);
      setSourceLabel(label);
      setDetection(null);
      setVisualReady(false);
      setVideoDuration(0);
      setVideoCurrentTime(0);
      setIsPlaying(false);
      sourceVisualRef.current = null;
      setStatus('analyzing');

      try {
        const img = await loadImageElement(url);
        if (!mountedRef.current || runIdRef.current !== myRunId) return;

        const naturalW = img.naturalWidth || img.width;
        const naturalH = img.naturalHeight || img.height;
        if (naturalW <= 0 || naturalH <= 0) {
          throw new Error('图片尺寸无效，无法进行姿态分析');
        }

        const { width, height } = computeExportDimensions(naturalW, naturalH, 1600);
        sourceVisualRef.current = {
          element: img,
          imageSrc: url,
          width,
          height,
        };
        setVisualReady(true);
        setSourceDims({ width, height });

        const ready = await ensureEngineReady('IMAGE', myRunId);
        if (!ready) return;

        setStatus('analyzing');
        const cacheKey = options?.cacheKey ?? (options?.isObjectUrl ? '' : url);
        const output = cacheKey
          ? await poseEngine.detectImageCached(cacheKey, img, naturalW, naturalH)
          : await poseEngine.detectImage(img, naturalW, naturalH);
        if (!mountedRef.current || runIdRef.current !== myRunId) return;

        setDetection(output);
        setStatus('ready');
      } catch (err) {
        if (!mountedRef.current || runIdRef.current !== myRunId) return;
        setStatus('error');
        setErrorMessage(
          err instanceof Error ? err.message : '姿态识别失败，请更换清晰画面后重试'
        );
      }
    },
    [ensureEngineReady, revokeSourceObjectUrl, stopLiveCamera]
  );

  // 0ms 秒开预演 + 空闲后台静默预热 MediaPipe
  useEffect(() => {
    if (!initialSourceUrl) {
      if (mode === 'lab') {
        const heroUrl = assetUrl(HERO_DEEP_SQUAT_IMAGE_PATH);
        let cancelled = false;
        setInputMode('samples');
        setActiveSampleId('deep-squat');
        setPresetId('DEEP_SQUAT');
        setSourceType('image');
        setSourceUrl(heroUrl);
        setSourceLabel('深蹲（过顶深蹲）');
        setSourceDims({ width: 1024, height: 1024 });
        setDetection(HERO_DEEP_SQUAT_PRESET);
        setVisualReady(false);
        setStatus('ready');

        void loadImageElement(heroUrl).then((img) => {
          if (cancelled || !mountedRef.current) return;
          sourceVisualRef.current = {
            element: img,
            imageSrc: heroUrl,
            width: 1024,
            height: 1024,
          };
          setVisualReady(true);
          const canvas = canvasRef.current;
          if (canvas && viewMode === 'canvas') {
            const heroReport = analyzePoseMetrics(
              HERO_DEEP_SQUAT_PRESET.landmarks,
              HERO_DEEP_SQUAT_PRESET.worldLandmarks,
              'DEEP_SQUAT',
              1
            );
            renderPoseToCanvas(
              canvas,
              img,
              1024,
              1024,
              HERO_DEEP_SQUAT_PRESET,
              heroReport,
              overlayOptions
            );
          }
        }).catch(() => {});

        // 利用浏览器空闲期静默预热 Worker/模型（不阻断首屏交互）
        const idleCb =
          typeof window !== 'undefined' && 'requestIdleCallback' in window
            ? (window as unknown as { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback
            : null;
        if (idleCb) {
          idleCb(() => poseEngine.prewarm('IMAGE'), { timeout: 1800 });
        } else {
          window.setTimeout(() => poseEngine.prewarm('IMAGE'), 900);
        }

        return () => {
          cancelled = true;
        };
      }
      return;
    }

    const detectedType = inferSourceType(initialSourceUrl, initialSourceType);
    if (detectedType === 'image') {
      void runImageAnalysis(initialSourceUrl, movementTitle || '当前动作实拍图', {
        sampleId: null,
        cacheKey: initialSourceUrl,
      });
      return;
    }

    stopLiveCamera();
    runIdRef.current += 1;
    revokeSourceObjectUrl();
    pendingInitialVideoAnalyzeRef.current = true;
    setInputMode('video');
    setActiveSampleId(null);
    setErrorMessage('');
    setSourceType('video');
    setSourceUrl(initialSourceUrl);
    setSourceLabel(movementTitle || '当前动作视频');
    setDetection(null);
    setViewMode('canvas');
    setVideoDuration(0);
    setVideoCurrentTime(0);
    setIsPlaying(false);
    sourceVisualRef.current = null;
    setVisualReady(false);
    setStatus('idle');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSourceUrl, initialSourceType, mode]);

  const captureFreezeCanvas = (srcEl: CanvasImageSource, w: number, h: number): HTMLCanvasElement => {
    const dims = computeExportDimensions(w, h, 1600);
    const snap = document.createElement('canvas');
    snap.width = dims.width;
    snap.height = dims.height;
    const ctx = snap.getContext('2d');
    if (ctx) {
      ctx.drawImage(srcEl, 0, 0, dims.width, dims.height);
    }
    return snap;
  };

  const analyzeCurrentVideoFrame = useCallback(async () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (!videoEl.paused) {
      videoEl.pause();
    }

    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    if (videoEl.readyState < 2 || vw <= 0 || vh <= 0) {
      setStatus('error');
      setErrorMessage('视频帧尚未解码完成，请稍候或拖动进度条后重试');
      return;
    }

    const myRunId = runIdRef.current + 1;
    runIdRef.current = myRunId;
    setErrorMessage('');

    try {
      const snapCanvas = captureFreezeCanvas(videoEl, vw, vh);
      sourceVisualRef.current = {
        element: snapCanvas,
        imageSrc: null,
        width: snapCanvas.width,
        height: snapCanvas.height,
      };
      setVisualReady(true);
      setSourceDims({ width: snapCanvas.width, height: snapCanvas.height });

      const ready = await ensureEngineReady('VIDEO', myRunId);
      if (!ready) return;

      setStatus('analyzing');
      const output = await poseEngine.detectVideoFrame(
        videoEl,
        performance.now(),
        vw,
        vh
      );
      if (!mountedRef.current || runIdRef.current !== myRunId) return;

      setDetection(output);
      setStatus('ready');
    } catch (err) {
      if (!mountedRef.current || runIdRef.current !== myRunId) return;
      setStatus('error');
      setErrorMessage(
        err instanceof Error ? err.message : '视频当前帧姿态分析失败，请重新定位帧后重试'
      );
    }
  }, [ensureEngineReady]);

  // 图层或预设变化时仅做零 Base64 纯 Canvas 2D 重绘（< 0.5ms）
  useEffect(() => {
    const canvas = canvasRef.current;
    const visual = sourceVisualRef.current;
    if (!visualReady || !canvas || !visual?.element || !detection || !report || cameraActive) {
      return;
    }
    renderPoseToCanvas(
      canvas,
      visual.element,
      visual.width,
      visual.height,
      detection,
      report,
      {
        ...overlayOptions,
        transparentBackdrop: false,
        revealProgress: 1,
      }
    );
  }, [visualReady, detection, report, overlayOptions, cameraActive]);

  // 启动实时摄像头 + One-Euro 防抖 + 丢帧跳过调度循环
  const startLiveCamera = useCallback(
    async (targetFacing: 'environment' | 'user' = facingMode) => {
      stopLiveCamera();
      const myRunId = runIdRef.current + 1;
      runIdRef.current = myRunId;

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setStatus('error');
        setErrorMessage('当前浏览器或非 HTTPS 环境不支持实时摄像头，请使用图片示例或上传短视频分析。');
        return;
      }

      setInputMode('camera');
      setErrorMessage('');
      setActiveSampleId(null);
      setSourceLabel('实时摄像头追踪');
      setViewMode('canvas');
      setStatus('loading-model');

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: targetFacing,
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (!mountedRef.current || runIdRef.current !== myRunId) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        liveStreamRef.current = stream;

        const ready = await ensureEngineReady('VIDEO', myRunId);
        if (!ready) {
          stopLiveCamera();
          return;
        }

        const videoEl = liveVideoRef.current;
        if (!videoEl) {
          stopLiveCamera();
          return;
        }
        videoEl.srcObject = stream;
        await videoEl.play();

        if (!mountedRef.current || runIdRef.current !== myRunId) {
          stopLiveCamera();
          return;
        }

        livePoseFilterRef.current.reset();
        fpsWindowRef.current = { start: performance.now(), frames: 0 };
        setCameraActive(true);
        setStatus('live');

        const loop = () => {
          if (!mountedRef.current || runIdRef.current !== myRunId || !liveStreamRef.current) {
            return;
          }
          const vid = liveVideoRef.current;
          const overlay = liveOverlayCanvasRef.current;
          if (vid && overlay && vid.readyState >= 2 && vid.videoWidth > 0 && !liveInFlightRef.current) {
            liveInFlightRef.current = true;
            const vw = vid.videoWidth;
            const vh = vid.videoHeight;
            const ts = performance.now();

            void poseEngine
              .detectVideoFrame(vid, ts, vw, vh)
              .then((rawOut) => {
                if (!mountedRef.current || runIdRef.current !== myRunId || !liveStreamRef.current) {
                  return;
                }
                const smoothedLandmarks = rawOut.detected
                  ? livePoseFilterRef.current.filter(rawOut.landmarks, ts)
                  : [];
                const smoothedOutput: PoseDetectionOutput = {
                  ...rawOut,
                  landmarks: smoothedLandmarks,
                };
                setDetection(smoothedOutput);
                setSourceDims({ width: vw, height: vh });

                const aspect = vw > 0 && vh > 0 ? vw / vh : 1;
                const liveReport = analyzePoseMetrics(
                  smoothedLandmarks,
                  smoothedOutput.worldLandmarks,
                  presetIdRef.current,
                  aspect
                );
                renderPoseToCanvas(overlay, null, vw, vh, smoothedOutput, liveReport, {
                  ...overlayOptionsRef.current,
                  transparentBackdrop: true,
                  showWatermark: false,
                  revealProgress: 1,
                });

                fpsWindowRef.current.frames += 1;
                const elapsed = performance.now() - fpsWindowRef.current.start;
                if (elapsed >= 600) {
                  setCameraFps(Math.round((fpsWindowRef.current.frames * 1000) / elapsed));
                  fpsWindowRef.current = { start: performance.now(), frames: 0 };
                }
              })
              .catch(() => {})
              .finally(() => {
                liveInFlightRef.current = false;
              });
          }
          liveRafRef.current = requestAnimationFrame(loop);
        };
        liveRafRef.current = requestAnimationFrame(loop);
      } catch (err) {
        stopLiveCamera();
        if (!mountedRef.current || runIdRef.current !== myRunId) return;
        setStatus('error');
        const msg = err instanceof Error ? err.message : '';
        if (/Permission|NotAllowed|denied/i.test(msg)) {
          setErrorMessage('未获得摄像头权限：请在浏览器地址栏允许相机访问，或直接点击下方动作示例图体验。');
        } else {
          setErrorMessage('未检测到可用摄像头设备（或当前设备正被占用），已保留图片与短视频离线分析功能。');
        }
      }
    },
    [ensureEngineReady, facingMode, stopLiveCamera]
  );

  // 实时摄像头定格抓拍
  const captureLiveFreezeFrame = useCallback(() => {
    const vid = liveVideoRef.current;
    if (!vid || vid.videoWidth <= 0 || vid.videoHeight <= 0) return;

    setShutterFlashing(true);
    if (shutterTimerRef.current !== null) window.clearTimeout(shutterTimerRef.current);
    shutterTimerRef.current = window.setTimeout(() => setShutterFlashing(false), 300);

    const vw = vid.videoWidth;
    const vh = vid.videoHeight;
    const snap = captureFreezeCanvas(vid, vw, vh);
    sourceVisualRef.current = {
      element: snap,
      imageSrc: null,
      width: snap.width,
      height: snap.height,
    };
    setVisualReady(true);
    setSourceDims({ width: snap.width, height: snap.height });
    setSourceType('image');
    setSourceUrl(null);
    setSourceLabel(`实时抓拍帧 (${activePreset.titleZh})`);

    stopLiveCamera();
    setStatus('ready');
  }, [activePreset.titleZh, stopLiveCamera]);

  const startCountdownCapture = () => {
    if (!cameraActive || countdownSec !== null) return;
    setCountdownSec(3);
    let left = 3;
    countdownTimerRef.current = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        if (countdownTimerRef.current !== null) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setCountdownSec(null);
        captureLiveFreezeFrame();
      } else {
        setCountdownSec(left);
      }
    }, 1000);
  };

  const handleSelectSample = (sample: PoseSampleItem) => {
    setPresetId(sample.presetId);
    const url = getPoseSampleUrl(sample);
    void runImageAnalysis(url, sample.titleZh, {
      sampleId: sample.id,
      cacheKey: url,
    });
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setStatus('error');
      setErrorMessage('请选择有效的图片文件（JPG / PNG / WebP）');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setStatus('error');
      setErrorMessage('照片文件过大，请选择 24MB 以内的图片');
      return;
    }

    revokeSourceObjectUrl();
    const objectUrl = URL.createObjectURL(file);
    objectUrlRef.current = objectUrl;
    void runImageAnalysis(objectUrl, file.name || '本地上传照片', {
      sampleId: null,
      isObjectUrl: true,
    });
  };

  const handleVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('video/')) {
      setStatus('error');
      setErrorMessage('请选择有效的短视频文件（MP4 / WebM / MOV）');
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setStatus('error');
      setErrorMessage('短视频文件过大，请选择 20MB 以内的视频');
      return;
    }

    stopLiveCamera();
    runIdRef.current += 1;
    revokeSourceObjectUrl();
    const objectUrl = URL.createObjectURL(file);
    objectUrlRef.current = objectUrl;
    pendingInitialVideoAnalyzeRef.current = false;

    setInputMode('video');
    setActiveSampleId(null);
    setErrorMessage('');
    setSourceType('video');
    setSourceUrl(objectUrl);
    setSourceLabel(file.name || '本地短视频');
    setDetection(null);
    setViewMode('canvas');
    setVideoDuration(0);
    setVideoCurrentTime(0);
    setIsPlaying(false);
    sourceVisualRef.current = null;
    setVisualReady(false);
    setStatus('idle');
  };

  const togglePlayPause = () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (videoEl.paused) {
      void videoEl.play().catch(() => setIsPlaying(false));
    } else {
      videoEl.pause();
    }
  };

  const seekVideoTo = (targetTime: number) => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (!videoEl.paused) videoEl.pause();
    const maxTime = Number.isFinite(videoEl.duration) ? videoEl.duration : videoDuration;
    const clamped = Math.max(0, Math.min(maxTime || 0, targetTime));
    videoEl.currentTime = clamped;
    setVideoCurrentTime(clamped);
  };

  const toggleLayer = (key: keyof PoseOverlayOptions) => {
    setOverlayOptions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleDownloadJpeg = () => {
    const visual = sourceVisualRef.current;
    if (!visual?.element || !detection || !report) return;
    const exportCanvas = createExportCanvasFromSource(visual, detection, report, overlayOptions);
    const exported = exportAnnotatedJpeg(exportCanvas);
    const link = document.createElement('a');
    link.href = exported.dataUrl;
    link.download = `动衡姿态标注-${presetId.toLowerCase()}-${Date.now()}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopySummary = async () => {
    if (!report?.summaryText) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(report.summaryText);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = report.summaryText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedSummary(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setErrorMessage('剪贴板复制失败，请手动选中下方摘要复制');
    }
  };

  const handleSaveToAssessment = async () => {
    const visual = sourceVisualRef.current;
    if (!visual?.element || !detection || !report || !report.detected || saving || isBusy) {
      return;
    }
    setErrorMessage('');
    try {
      const exportCanvas = createExportCanvasFromSource(visual, detection, report, overlayOptions);
      const exported = exportAnnotatedJpeg(exportCanvas);
      const payload: PoseSavePayload = {
        filename: `pose-${presetId.toLowerCase()}-${Date.now()}.jpg`,
        mimeType: 'image/jpeg',
        dataBase64: exported.dataUrl,
        summaryText: report.summaryText,
        appendNote,
      };
      await onSaveAnnotated?.(payload);
      if (mountedRef.current && status === 'error') {
        setStatus('ready');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : '保存标注图失败，请稍后重试');
    }
  };

  const isBusy = status === 'loading-model' || status === 'analyzing';
  const canCurtain = Boolean(
    !cameraActive && detection && visualReady && (sourceUrl || visualReady)
  );
  const canSaveAssessment = Boolean(
    !cameraActive && detection && report && report.detected && visualReady && !isBusy && !saving
  );

  const generalPresets = POSE_PRESETS.filter((p) => p.category === 'GENERAL');
  const fmsPresets = POSE_PRESETS.filter((p) => p.category === 'FMS');
  const sfmaPresets = POSE_PRESETS.filter((p) => p.category === 'SFMA');

  const backendBadgeText = useMemo(() => {
    if (!detection) return '待命 · 端侧引擎';
    if (detection.executionBackend === 'preset') return '0ms 预演数据 · 后台已预热';
    const hw = detection.delegate === 'GPU' ? 'WebGL GPU' : 'CPU 降级';
    const thread = detection.executionBackend === 'worker' ? 'Worker 零阻塞' : '主线程兼容';
    const speed = detection.fromCache ? 'LRU 缓存 0ms' : `${Math.round(detection.inferenceMs)} ms`;
    return `${hw} · ${thread} · ${speed}`;
  }, [detection]);

  const visualContainerMaxH =
    mode === 'assessment'
      ? isMobileUi
        ? 'max-h-[260px]'
        : 'max-h-[340px]'
      : isMobileUi
        ? 'max-h-[340px]'
        : 'max-h-[470px]';

  // 右侧仪表盘 / 手机详情抽屉复用的量角器与摘要区
  const telemetryAndSummaryBlock = (
    <div className="space-y-3">
      {detection && report ? (
        !report.detected ? (
          <div className="rounded-2xl border border-amber-400/30 bg-amber-950/35 p-3.5 text-xs text-amber-100">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="space-y-1">
                <p className="font-bold">未检测到完整人体关键点</p>
                <p className="leading-relaxed text-amber-200/85">
                  请尝试正/侧面全身清晰画面、保证头足完整入镜或更换内置示例图。
                </p>
                <p className="text-[11px] text-amber-300/80">{report.cameraHint}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5">
            {report.metrics.map((metric) => (
              <MetricDialCard key={metric.id} metric={metric} />
            ))}
          </div>
        )
      ) : (
        <div className="rounded-2xl border border-white/10 bg-[#0a1818] p-4 text-center text-xs text-slate-400">
          尚未生成关节角度读数，请选择动作示例或对当前画面执行分析。
        </div>
      )}

      {report && (
        <div className="rounded-2xl border border-white/10 bg-[#091515] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#2FD3C5]">中文观察摘要</span>
            <span className="text-[10px] tabular-nums text-slate-400">
              关键点 {detection?.visibleCount ?? 0}/33 · 置信度{' '}
              {Math.round((detection?.avgVisibility ?? 0) * 100)}%
            </span>
          </div>
          <p className="select-text text-xs leading-relaxed text-slate-200">{report.summaryText}</p>
          <p className="text-[10px] leading-relaxed text-slate-400">{POSE_DISCLAIMER_ZH}</p>
        </div>
      )}
    </div>
  );

  return (
    <div
      className={`text-slate-100 ${
        mode === 'lab'
          ? 'rounded-[26px] border border-[#2fd3c5]/18 bg-[#060f0f] p-3 sm:p-4 shadow-[0_28px_70px_-30px_rgba(0,0,0,0.75)]'
          : 'rounded-2xl border border-[#2fd3c5]/18 bg-[#071111] p-3 space-y-3'
      }`}
    >
      {/* 顶部控制条：预设选择 + 输入模式切换 */}
      <div
        className={`flex gap-2.5 border-b border-white/10 pb-3 ${
          isMobileUi ? 'flex-col items-stretch' : 'flex-row items-center justify-between'
        }`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2fd3c5]/30 bg-[#2fd3c5]/12 px-2.5 py-1 text-[11px] font-bold text-[#2FD3C5]">
            <Sparkles className="h-3 w-3" />
            光学姿态实验室
          </span>
          {movementTitle && (
            <span className="truncate text-xs font-bold text-white">{movementTitle}</span>
          )}
          {sourceLabel && (
            <span className="truncate rounded-full border border-white/12 bg-white/6 px-2.5 py-0.5 text-[11px] text-slate-300">
              {sourceLabel}
            </span>
          )}
        </div>

        <div className={`flex flex-wrap items-center gap-2 ${isMobileUi ? 'justify-between' : ''}`}>
          <select
            id="pose-preset-select"
            aria-label="选择测量动作预设"
            value={presetId}
            onChange={(e) => setPresetId(e.target.value as PosePresetId)}
            className="min-w-0 flex-1 rounded-xl border border-[#2fd3c5]/25 bg-[#0c1d1d] px-3 py-1.5 text-xs font-semibold text-white outline-none transition focus:border-[#2fd3c5] sm:w-52 sm:flex-none"
          >
            <optgroup label="通用体态">
              {generalPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titleZh}
                </option>
              ))}
            </optgroup>
            <optgroup label="FMS 功能动作筛查">
              {fmsPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titleZh}
                </option>
              ))}
            </optgroup>
            <optgroup label="SFMA 选择性功能动作评估">
              {sfmaPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titleZh}
                </option>
              ))}
            </optgroup>
          </select>

          <div className="flex items-center gap-1.5">
            <label
              onMouseEnter={() => poseEngine.prewarm('IMAGE')}
              className="pressable inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-white/6 px-2.5 py-1.5 text-[11px] font-semibold text-slate-100 transition hover:border-[#2fd3c5]/45 hover:bg-[#2fd3c5]/12"
            >
              <ImagePlus className="h-3.5 w-3.5 text-[#2FD3C5]" />
              传图
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageFileChange}
                disabled={isBusy}
              />
            </label>

            <label className="pressable inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-white/6 px-2.5 py-1.5 text-[11px] font-semibold text-slate-100 transition hover:border-[#2fd3c5]/45 hover:bg-[#2fd3c5]/12">
              <Film className="h-3.5 w-3.5 text-amber-300" />
              视频
              <input
                type="file"
                accept="video/*"
                className="hidden"
                onChange={handleVideoFileChange}
                disabled={isBusy}
              />
            </label>

            <button
              type="button"
              onClick={() => {
                if (cameraActive) {
                  stopLiveCamera();
                  setStatus('ready');
                } else {
                  void startLiveCamera(facingMode);
                }
              }}
              className={`pressable inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                cameraActive
                  ? 'border-rose-400/50 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                  : 'border-[#2fd3c5]/40 bg-[#2fd3c5]/15 text-[#2FD3C5] hover:bg-[#2fd3c5]/25'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              {cameraActive ? '关闭相机' : '实时相机'}
            </button>
          </div>
        </div>
      </div>

      {/* 主体：桌面 12 栏精密暗房（左 8 栏光学主台 + 右 4 栏量角器仪表）；手机上下紧凑流 */}
      <div
        className={`mt-3 grid gap-3.5 ${
          mode === 'lab' && !isMobileUi ? 'lg:grid-cols-12 items-start' : 'grid-cols-1'
        }`}
      >
        {/* 左侧光学主台 */}
        <div className={mode === 'lab' && !isMobileUi ? 'lg:col-span-8 space-y-3' : 'space-y-3'}>
          {/* 实时光学舞台 */}
          <div className="optical-bench-grid relative overflow-hidden rounded-2xl border border-[#2fd3c5]/20 p-2.5 sm:p-3">
            {/* 四角极细光学准星 */}
            <div className="pointer-events-none absolute left-2 top-2 h-3 w-3 border-l-2 border-t-2 border-[#2fd3c5]/45" />
            <div className="pointer-events-none absolute right-2 top-2 h-3 w-3 border-r-2 border-t-2 border-[#2fd3c5]/45" />
            <div className="pointer-events-none absolute bottom-2 left-2 h-3 w-3 border-b-2 border-l-2 border-[#2fd3c5]/45" />
            <div className="pointer-events-none absolute bottom-2 right-2 h-3 w-3 border-b-2 border-r-2 border-[#2fd3c5]/45" />

            {/* 顶部悬浮遥测条 */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="optical-hud-glass inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold tabular-nums text-[#2FD3C5]">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    cameraActive
                      ? 'animate-pulse bg-emerald-400'
                      : detection?.executionBackend === 'preset'
                        ? 'bg-amber-400'
                        : 'bg-[#2FD3C5]'
                  }`}
                />
                <span className="truncate">
                  {cameraActive
                    ? `实时追踪 · ${cameraFps || '--'} FPS · One-Euro 防抖`
                    : backendBadgeText}
                </span>
              </div>

              {!cameraActive && (
                <SlidingSegmentedControl
                  size="sm"
                  value={viewMode}
                  disabled={!canCurtain}
                  onChange={(val) => {
                    if (val === 'curtain' && !canCurtain) return;
                    setViewMode(val as ViewMode);
                  }}
                  options={[
                    { value: 'canvas', label: '骨骼画布' },
                    { value: 'curtain', label: '滑帘对照' },
                  ]}
                />
              )}
            </div>

            {/* 短视频时间轴（仅在视频模式下展示） */}
            {inputMode === 'video' && sourceType === 'video' && sourceUrl && !cameraActive && (
              <div className="mb-3 space-y-2 rounded-xl border border-white/10 bg-[#060f0f]/80 p-2.5">
                <div className="relative overflow-hidden rounded-xl bg-black">
                  <video
                    ref={videoRef}
                    src={sourceUrl}
                    controls={false}
                    playsInline
                    muted
                    onLoadedMetadata={(e) => {
                      const dur = e.currentTarget.duration;
                      setVideoDuration(Number.isFinite(dur) ? dur : 0);
                      setVideoCurrentTime(e.currentTarget.currentTime || 0);
                    }}
                    onLoadedData={() => {
                      if (pendingInitialVideoAnalyzeRef.current) {
                        pendingInitialVideoAnalyzeRef.current = false;
                        void analyzeCurrentVideoFrame();
                      }
                    }}
                    onTimeUpdate={(e) => setVideoCurrentTime(e.currentTarget.currentTime || 0)}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => setIsPlaying(false)}
                    onError={() => {
                      pendingInitialVideoAnalyzeRef.current = false;
                      setIsPlaying(false);
                      setStatus('error');
                      setErrorMessage(
                        '该视频格式暂不支持当前浏览器解码或文件已损坏，请换用常见 H.264 MP4 / WebM 短视频或改用照片分析。'
                      );
                    }}
                    className="max-h-[210px] w-full object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="range"
                    aria-label="视频时间轴定位"
                    min={0}
                    max={Math.max(videoDuration, 0.1)}
                    step={0.05}
                    value={Math.min(videoCurrentTime, Math.max(videoDuration, 0.1))}
                    onChange={(e) => seekVideoTo(Number(e.target.value))}
                    className="h-1.5 flex-1 cursor-pointer accent-[#2FD3C5]"
                  />
                  <span className="tabular-nums text-[11px] text-slate-300">
                    {formatSeconds(videoCurrentTime)} / {formatSeconds(videoDuration)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={togglePlayPause}
                      className="pressable inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      {isPlaying ? '暂停' : '播放'}
                    </button>
                    <button
                      type="button"
                      onClick={() => seekVideoTo(videoCurrentTime - 0.1)}
                      className="pressable rounded-lg border border-white/15 bg-white/8 px-2 py-1 text-[11px] tabular-nums text-slate-200"
                    >
                      −0.1s
                    </button>
                    <button
                      type="button"
                      onClick={() => seekVideoTo(videoCurrentTime + 0.1)}
                      className="pressable rounded-lg border border-white/15 bg-white/8 px-2 py-1 text-[11px] tabular-nums text-slate-200"
                    >
                      +0.1s
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void analyzeCurrentVideoFrame()}
                    className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[#2FD3C5] px-3 py-1 text-[11px] font-bold text-[#061313] transition hover:bg-[#5ce2d6] disabled:opacity-55"
                  >
                    <Activity className="h-3.5 w-3.5" />
                    分析当前帧
                  </button>
                </div>
              </div>
            )}

            {/* 主视觉渲染区 */}
            {status === 'loading-model' || status === 'analyzing' ? (
              <div className="flex min-h-[240px] flex-col items-center justify-center gap-2.5 text-xs font-semibold text-[#2FD3C5]">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span>
                  {status === 'loading-model'
                    ? '正在后台 Worker 线程唤醒端侧 MediaPipe 模型（仅首次约 2 秒）…'
                    : '正在解算 33 骨骼关键点与生物力学量角器…'}
                </span>
              </div>
            ) : null}

            {status === 'error' && errorMessage && (
              <div className="mb-2 flex items-start gap-2.5 rounded-xl border border-rose-400/35 bg-rose-950/50 px-3.5 py-3 text-xs text-rose-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <div className="space-y-1">
                  <p className="font-bold">分析提示</p>
                  <p className="text-rose-200/90">{errorMessage}</p>
                </div>
              </div>
            )}

            {/* 实时摄像头视频 + 透明骨骼叠加层 */}
            <div className={cameraActive ? 'relative overflow-hidden rounded-xl bg-black' : 'hidden'}>
              <video
                ref={liveVideoRef}
                playsInline
                muted
                className={`mx-auto ${visualContainerMaxH} w-full object-contain ${
                  facingMode === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
              <canvas
                ref={liveOverlayCanvasRef}
                className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${
                  facingMode === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
              {countdownSec !== null && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
                  <span className="text-6xl font-black tabular-nums text-[#2FD3C5] drop-shadow-[0_0_24px_rgba(47,211,197,0.8)]">
                    {countdownSec}
                  </span>
                </div>
              )}
              {shutterFlashing && (
                <div className="shutter-flash pointer-events-none absolute inset-0 bg-white" />
              )}

              {/* 实时摄像头快门操作浮条 */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 pb-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = facingMode === 'environment' ? 'user' : 'environment';
                    setFacingMode(next);
                    void startLiveCamera(next);
                  }}
                  className="pressable inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <SwitchCamera className="h-3.5 w-3.5 text-[#2FD3C5]" />
                  翻转镜头
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={startCountdownCapture}
                    disabled={countdownSec !== null}
                    className="pressable inline-flex items-center gap-1.5 rounded-xl border border-[#2fd3c5]/40 bg-[#0d2222] px-3 py-1.5 text-xs font-bold text-[#2FD3C5] disabled:opacity-50"
                  >
                    <Video className="h-3.5 w-3.5" />
                    3 秒倒计时抓拍
                  </button>
                  <button
                    type="button"
                    onClick={captureLiveFreezeFrame}
                    className="pressable inline-flex items-center gap-1.5 rounded-xl bg-[#2FD3C5] px-3.5 py-1.5 text-xs font-extrabold text-[#061313]"
                  >
                    <Aperture className="h-4 w-4" />
                    立即定格分析
                  </button>
                </div>
              </div>
            </div>

            {/* 空闲提示（仅评估模式传入短视频尚未抽帧时） */}
            {status === 'idle' && !detection && !cameraActive && (
              <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 px-4 py-6 text-center">
                <Activity className="h-7 w-7 text-[#2FD3C5]" />
                <p className="text-xs font-bold text-white">
                  {sourceType === 'video'
                    ? '请拖动上方视频进度条定帧，再点击「分析当前帧」'
                    : '请选择下方示例图、上传本地影像或开启实时相机'}
                </p>
                <p className="text-[11px] text-slate-400">
                  全部推理在本地浏览器 Worker 线程完成，原始影像绝不上传服务器。
                </p>
              </div>
            )}

            {/* 主静态/冻结帧画布（单 Canvas 直接渲染，始终保留挂载便于随时导出） */}
            <div
              className={
                !cameraActive && viewMode === 'canvas' && detection && !isBusy
                  ? 'relative overflow-hidden rounded-xl'
                  : 'hidden'
              }
            >
              <canvas
                ref={canvasRef}
                className={`mx-auto ${visualContainerMaxH} w-full rounded-xl object-contain`}
              />
            </div>

            {/* 硬件加速零 Base64 实时滑帘对照 */}
            {!cameraActive && viewMode === 'curtain' && canCurtain && detection && report && (
              <LiveCanvasCurtain
                imageSrc={sourceUrl}
                sourceElement={sourceUrl ? null : sourceVisualRef.current?.element}
                sourceWidth={sourceDims.width}
                sourceHeight={sourceDims.height}
                detection={detection}
                report={report}
                overlayOptions={overlayOptions}
                title={report.presetTitle}
                aspectClassName={visualContainerMaxH}
                animateReveal={false}
              />
            )}

            {/* 底部悬浮图层开关（毫秒级矢量重绘，零 toDataURL 耗时） */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                  <Layers className="h-3.5 w-3.5 text-[#2FD3C5]" />
                  图层
                </span>
                {LAYER_TOGGLES.map((item) => {
                  const active = Boolean(overlayOptions[item.key]);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleLayer(item.key)}
                      className={`pressable rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                        active
                          ? 'border-[#2fd3c5]/50 bg-[#2fd3c5]/16 text-[#2FD3C5]'
                          : 'border-white/12 bg-white/5 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {isMobileUi && detection && report && (
                <button
                  type="button"
                  onClick={() => setMobileDetailOpen(true)}
                  className="pressable inline-flex items-center gap-1 rounded-full border border-[#2fd3c5]/40 bg-[#2fd3c5]/14 px-3 py-1 text-[11px] font-bold text-[#2FD3C5]"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  展开 {report.metrics.length} 项量角读数
                </button>
              )}
            </div>
          </div>

          {/* 胶片式动作示例缩略图条（单行横向快速切换） */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>动作胶片库 · 点击即刻端侧测算（二次切换命中 0ms 缓存）</span>
              {mode === 'assessment' && defaultSampleUrl && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void runImageAnalysis(defaultSampleUrl, movementTitle || '标准示范动作', {
                      sampleId: null,
                      cacheKey: defaultSampleUrl,
                    })
                  }
                  className="pressable inline-flex items-center gap-1 text-[#2FD3C5] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" />
                  用当前动作标准图试测
                </button>
              )}
            </div>

            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {POSE_SAMPLES.map((sample) => {
                const selected = activeSampleId === sample.id && !cameraActive;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    disabled={isBusy}
                    onMouseEnter={() => poseEngine.prewarm('IMAGE')}
                    onClick={() => handleSelectSample(sample)}
                    className={`pressable group flex shrink-0 items-center gap-2 rounded-xl border p-1.5 pr-2.5 text-left transition ${
                      selected
                        ? 'border-[#2fd3c5] bg-[#2fd3c5]/14 shadow-[0_0_18px_-6px_rgba(47,211,197,0.65)]'
                        : 'border-white/10 bg-[#0b1818] hover:border-white/25'
                    }`}
                  >
                    <img
                      src={getPoseSampleUrl(sample)}
                      alt={sample.titleZh}
                      loading="lazy"
                      className="h-10 w-10 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold text-[#2FD3C5]">{sample.tagZh}</div>
                      <div className="max-w-[92px] truncate text-[11px] font-semibold text-slate-100">
                        {sample.titleZh}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 右侧精密量角器仪表盘与动作操作栏 */}
        <div
          className={`space-y-3 ${
            mode === 'lab' && !isMobileUi
              ? 'lg:col-span-4 rounded-2xl border border-white/10 bg-[#0a1616] p-3.5'
              : ''
          }`}
        >
          {/* 桌面直接显示全部量角仪表；手机预览紧凑显示前 2 项关键指标，完整指标可一键拉起抽屉 */}
          {!isMobileUi ? (
            telemetryAndSummaryBlock
          ) : (
            detection &&
            report && (
              <div className="space-y-2.5">
                {report.detected ? (
                  <div className="grid grid-cols-1 gap-2">
                    {report.metrics.slice(0, 2).map((metric) => (
                      <MetricDialCard key={metric.id} metric={metric} />
                    ))}
                  </div>
                ) : (
                  telemetryAndSummaryBlock
                )}
              </div>
            )
          )}

          {/* 操作栏：Lab 导出 / Assessment 写回 */}
          {mode === 'lab' ? (
            <div className={`flex gap-2 ${isMobileUi ? 'flex-col' : 'flex-col'}`}>
              <button
                type="button"
                disabled={!detection || !report}
                onClick={handleCopySummary}
                className="pressable inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/6 px-3.5 py-2.5 text-xs font-bold text-slate-100 transition hover:border-[#2fd3c5]/45 hover:text-[#2FD3C5] disabled:opacity-45"
              >
                {copiedSummary ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    已复制中文观察摘要
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    复制中文角度摘要
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={!detection || !report || !visualReady}
                onClick={handleDownloadJpeg}
                className="pressable inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2FD3C5] px-4 py-2.5 text-xs font-extrabold text-[#061313] shadow-[0_10px_24px_-8px_rgba(47,211,197,0.6)] transition hover:bg-[#5ce2d6] disabled:opacity-45"
              >
                <Download className="h-3.5 w-3.5" />
                导出诊断图（JPEG）
              </button>
            </div>
          ) : (
            <div
              className={`flex gap-3 rounded-2xl border border-white/10 bg-[#0b1818] p-3 ${
                isMobileUi ? 'flex-col items-stretch' : 'flex-row items-center justify-between'
              }`}
            >
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-200">
                <input
                  type="checkbox"
                  checked={appendNote}
                  onChange={(e) => setAppendNote(e.target.checked)}
                  className="h-4 w-4 rounded border-white/25 accent-[#2FD3C5]"
                />
                <span>同时将角度摘要追加到观察备注</span>
              </label>

              <div className={`flex flex-col gap-1 ${isMobileUi ? 'items-stretch' : 'items-end'}`}>
                <button
                  type="button"
                  disabled={!canSaveAssessment}
                  onClick={() => void handleSaveToAssessment()}
                  className="pressable inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2FD3C5] px-4 py-2 text-xs font-extrabold text-[#061313] transition hover:bg-[#5ce2d6] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  {saving ? '正在保存标注图…' : '保存标注图到当前动作'}
                </button>
                {!canSaveAssessment && !saving && (
                  <span className="text-[10px] text-slate-400">
                    需检出完整人体关键点并冻结帧后方可保存
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 手机端完整量角器与观察摘要抽屉 */}
      <BottomSheet
        open={mobileDetailOpen}
        onClose={() => setMobileDetailOpen(false)}
        title={report?.presetTitle || '关节角度测量仪'}
        subtitle="AI 辅助测量参考 · 33 关键点全项读数"
      >
        <div className="rounded-2xl bg-[#071212] p-3 text-slate-100">
          {telemetryAndSummaryBlock}
        </div>
      </BottomSheet>
    </div>
  );
};
