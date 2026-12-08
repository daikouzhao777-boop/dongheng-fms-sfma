import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Copy,
  Download,
  Film,
  ImagePlus,
  Layers,
  Loader2,
  Pause,
  Play,
  Save,
  Sparkles,
  Video,
} from 'lucide-react';
import { poseEngine, type PoseDetectionOutput, type PoseRunningMode } from '../lib/poseEngine';
import {
  analyzePoseMetrics,
  POSE_DISCLAIMER_ZH,
  POSE_PRESETS,
  POSE_PRESET_MAP,
  type PoseAnalysisReport,
  type PoseMetricStatus,
  type PosePresetId,
} from '../lib/poseMetrics';
import {
  computeExportDimensions,
  DEFAULT_POSE_OVERLAY_OPTIONS,
  exportAnnotatedJpeg,
  renderPoseToCanvas,
  type PoseOverlayOptions,
} from '../lib/poseRenderer';
import { POSE_SAMPLES, getPoseSampleUrl, type PoseSampleItem } from '../data/poseSamples';
import { usePhonePreview } from './PhonePreviewShell';
import { ImageCompareCurtain } from './ImageCompareCurtain';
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
  onSaveAnnotated?: (payload: PoseSavePayload) => Promise<void> | void;
}

type WorkbenchStatus = 'idle' | 'loading-model' | 'analyzing' | 'ready' | 'error';
type ViewMode = 'canvas' | 'curtain';

interface VisualSource {
  element: CanvasImageSource;
  width: number;
  height: number;
}

const MAX_IMAGE_BYTES = 24 * 1024 * 1024;
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;

const LAYER_TOGGLES: ReadonlyArray<{ key: keyof PoseOverlayOptions; label: string }> = [
  { key: 'showSkeleton', label: '骨架连线' },
  { key: 'showAngles', label: '角度标尺' },
  { key: 'showReferenceLines', label: '参考基线' },
  { key: 'colorByConfidence', label: '置信度热色' },
  { key: 'showWatermark', label: '动衡水印' },
];

const METRIC_STATUS_BADGE: Record<PoseMetricStatus, string> = {
  good: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  attention: 'border-amber-200 bg-amber-50 text-amber-700',
  unavailable: 'border-slate-200 bg-slate-100 text-slate-600',
};

const METRIC_CARD_ACCENT: Record<PoseMetricStatus, string> = {
  good: 'border-emerald-200/80 bg-white',
  attention: 'border-amber-300/80 bg-amber-50/35',
  unavailable: 'border-[#102626]/10 bg-[#f6f9f8]',
};

function inferSourceType(url: string, explicit?: 'image' | 'video'): 'image' | 'video' {
  if (explicit === 'image' || explicit === 'video') {
    return explicit;
  }
  if (/^data:video\//i.test(url) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url)) {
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

function createSnapshotFromSource(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number
): { canvas: HTMLCanvasElement; width: number; height: number; dataUrl: string } {
  const { width, height } = computeExportDimensions(srcWidth, srcHeight, 1600);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('浏览器 Canvas 渲染上下文不可用');
  }
  ctx.drawImage(source, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  return { canvas, width, height, dataUrl };
}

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

  const [presetId, setPresetId] = useState<PosePresetId>(initialPresetId ?? 'GENERAL');
  const [status, setStatus] = useState<WorkbenchStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);

  const [sourceType, setSourceType] = useState<'image' | 'video'>('image');
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState<string>('');
  const [originalDataUrl, setOriginalDataUrl] = useState<string | null>(null);
  const [annotatedDataUrl, setAnnotatedDataUrl] = useState<string | null>(null);

  const [detection, setDetection] = useState<PoseDetectionOutput | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('canvas');
  const [overlayOptions, setOverlayOptions] = useState<PoseOverlayOptions>({
    ...DEFAULT_POSE_OVERLAY_OPTIONS,
  });

  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [videoCurrentTime, setVideoCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [appendNote, setAppendNote] = useState<boolean>(true);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const sourceVisualRef = useRef<VisualSource | null>(null);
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

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      revokeSourceObjectUrl();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, [revokeSourceObjectUrl]);

  useEffect(() => {
    if (initialPresetId) {
      setPresetId(initialPresetId);
    }
  }, [initialPresetId]);

  const activePreset = POSE_PRESET_MAP[presetId] ?? POSE_PRESET_MAP.GENERAL;

  const report = useMemo<PoseAnalysisReport | null>(() => {
    if (!detection) {
      return null;
    }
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
      options?: { sampleId?: string | null; isObjectUrl?: boolean }
    ) => {
      const myRunId = runIdRef.current + 1;
      runIdRef.current = myRunId;

      if (!options?.isObjectUrl) {
        revokeSourceObjectUrl();
      }

      pendingInitialVideoAnalyzeRef.current = false;
      setErrorMessage('');
      setActiveSampleId(options?.sampleId ?? null);
      setSourceType('image');
      setSourceUrl(url);
      setSourceLabel(label);
      setDetection(null);
      setAnnotatedDataUrl(null);
      setOriginalDataUrl(null);
      setViewMode('canvas');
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

        const snapshot = createSnapshotFromSource(img, naturalW, naturalH);
        sourceVisualRef.current = {
          element: snapshot.canvas,
          width: snapshot.width,
          height: snapshot.height,
        };
        setOriginalDataUrl(snapshot.dataUrl);

        const ready = await ensureEngineReady('IMAGE', myRunId);
        if (!ready) return;

        setStatus('analyzing');
        const output = await poseEngine.detectImage(img, naturalW, naturalH);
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
    [ensureEngineReady, revokeSourceObjectUrl]
  );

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
      const snapshot = createSnapshotFromSource(videoEl, vw, vh);
      sourceVisualRef.current = {
        element: snapshot.canvas,
        width: snapshot.width,
        height: snapshot.height,
      };
      setOriginalDataUrl(snapshot.dataUrl);

      const ready = await ensureEngineReady('VIDEO', myRunId);
      if (!ready) return;

      setStatus('analyzing');
      const timestampMs = Math.round(videoEl.currentTime * 1000) + 1;
      const output = await poseEngine.detectVideoFrame(videoEl, timestampMs, vw, vh);
      if (!mountedRef.current || runIdRef.current !== myRunId) return;

      setDetection(output);
      setStatus('ready');
    } catch (err) {
      if (!mountedRef.current || runIdRef.current !== myRunId) return;
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : '视频抽帧分析失败，请重试');
    }
  }, [ensureEngineReady]);

  // 挂载或 initialSourceUrl 变更时自动加载并分析
  useEffect(() => {
    if (!initialSourceUrl) return;
    const resolvedType = inferSourceType(initialSourceUrl, initialSourceType);
    if (resolvedType === 'image') {
      void runImageAnalysis(initialSourceUrl, movementTitle || '当前动作画面');
      return;
    }

    runIdRef.current += 1;
    revokeSourceObjectUrl();
    pendingInitialVideoAnalyzeRef.current = true;
    setActiveSampleId(null);
    setErrorMessage('');
    setSourceType('video');
    setSourceUrl(initialSourceUrl);
    setSourceLabel(movementTitle || '当前动作视频');
    setDetection(null);
    setOriginalDataUrl(null);
    setAnnotatedDataUrl(null);
    setViewMode('canvas');
    setVideoDuration(0);
    setVideoCurrentTime(0);
    setIsPlaying(false);
    sourceVisualRef.current = null;
    setStatus('idle');
  }, [initialSourceUrl, initialSourceType, movementTitle, revokeSourceObjectUrl, runImageAnalysis]);

  // 图层开关或 preset 变更时：直接基于已有 detection + report 重绘，不重新跑 poseEngine
  useEffect(() => {
    const canvas = canvasRef.current;
    const visual = sourceVisualRef.current;
    if (!canvas || !visual || !detection || !report) {
      return;
    }
    renderPoseToCanvas(
      canvas,
      visual.element,
      visual.width,
      visual.height,
      detection,
      report,
      overlayOptions
    );
    try {
      setAnnotatedDataUrl(canvas.toDataURL('image/jpeg', 0.92));
    } catch {
      // 忽略异常画布导出
    }
  }, [detection, report, overlayOptions]);

  const handleSelectSample = (sample: PoseSampleItem) => {
    setPresetId(sample.presetId);
    void runImageAnalysis(getPoseSampleUrl(sample), sample.titleZh, {
      sampleId: sample.id,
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

    runIdRef.current += 1;
    revokeSourceObjectUrl();
    const objectUrl = URL.createObjectURL(file);
    objectUrlRef.current = objectUrl;
    pendingInitialVideoAnalyzeRef.current = false;

    setActiveSampleId(null);
    setErrorMessage('');
    setSourceType('video');
    setSourceUrl(objectUrl);
    setSourceLabel(file.name || '本地短视频');
    setDetection(null);
    setOriginalDataUrl(null);
    setAnnotatedDataUrl(null);
    setViewMode('canvas');
    setVideoDuration(0);
    setVideoCurrentTime(0);
    setIsPlaying(false);
    sourceVisualRef.current = null;
    setStatus('idle');
  };

  const togglePlayPause = () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (videoEl.paused) {
      void videoEl.play().catch(() => {
        setIsPlaying(false);
      });
    } else {
      videoEl.pause();
    }
  };

  const seekVideoTo = (targetTime: number) => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (!videoEl.paused) {
      videoEl.pause();
    }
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
    const canvas = canvasRef.current;
    if (!canvas || !detection) return;
    const exported = exportAnnotatedJpeg(canvas);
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
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedSummary(false);
      }, 2000);
    } catch {
      setErrorMessage('剪贴板复制失败，请手动选中下方摘要复制');
    }
  };

  const handleSaveToAssessment = async () => {
    if (!canvasRef.current || !detection || !report || !report.detected || saving || isBusy) {
      return;
    }
    setErrorMessage('');
    try {
      const exported = exportAnnotatedJpeg(canvasRef.current);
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
  const canCurtain = Boolean(originalDataUrl && annotatedDataUrl && detection);
  const canSaveAssessment = Boolean(
    detection && report && report.detected && !isBusy && !saving
  );

  const generalPresets = POSE_PRESETS.filter((p) => p.category === 'GENERAL');
  const fmsPresets = POSE_PRESETS.filter((p) => p.category === 'FMS');
  const sfmaPresets = POSE_PRESETS.filter((p) => p.category === 'SFMA');

  return (
    <div className="space-y-4 text-[#0f2322]">
      {/* 顶部动作预设切换与免责提示 */}
      <div className="rounded-2xl border border-[#102626]/10 bg-[#fafdfc] p-3.5 shadow-xs">
        <div
          className={`flex gap-3 ${
            isMobileUi ? 'flex-col items-stretch' : 'flex-row items-center justify-between'
          }`}
        >
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#176C6B]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#176C6B]">
                <Sparkles className="h-3 w-3" />
                端侧 AI 姿态测量
              </span>
              {movementTitle && (
                <span className="truncate text-xs font-bold text-[#0f2322]">{movementTitle}</span>
              )}
              {sourceLabel && (
                <span className="truncate rounded-full border border-[#102626]/10 bg-[#f1f5f4] px-2 py-0.5 text-[11px] text-[#3a4b4a]">
                  当前画面：{sourceLabel}
                </span>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-[#647877]">{activePreset.cameraHint}</p>
          </div>

          <div className={isMobileUi ? 'w-full' : 'w-64 shrink-0'}>
            <label className="sr-only" htmlFor="pose-preset-select">
              选择测量动作预设
            </label>
            <select
              id="pose-preset-select"
              value={presetId}
              onChange={(e) => setPresetId(e.target.value as PosePresetId)}
              className="w-full rounded-xl border border-[#102626]/14 bg-white px-3 py-2 text-xs font-semibold text-[#0f2322] shadow-2xs transition focus:border-[#176C6B] focus:outline-none"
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
          </div>
        </div>

        <div className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-[#C4633F]/20 bg-[#C4633F]/8 px-2.5 py-1.5 text-[11px] font-medium text-[#8a3e22]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#C4633F]" />
          <span>{POSE_DISCLAIMER_ZH}</span>
        </div>
      </div>

      {/* 输入源管理栏 */}
      <div className="rounded-2xl border border-[#102626]/10 bg-[#fafdfc] p-3.5 shadow-xs space-y-3">
        <div
          className={`flex gap-2.5 ${
            isMobileUi ? 'flex-col items-stretch' : 'flex-row items-center justify-between'
          }`}
        >
          <span className="text-xs font-bold text-[#0f2322]">选择示例或上传本地影像</span>
          <div className="flex flex-wrap items-center gap-2">
            {mode === 'assessment' && defaultSampleUrl && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runImageAnalysis(defaultSampleUrl, movementTitle || '当前动作示例图')
                }
                className="pressable inline-flex items-center gap-1.5 rounded-xl border border-[#176C6B]/30 bg-[#176C6B]/8 px-3 py-1.5 text-xs font-semibold text-[#176C6B] transition hover:bg-[#176C6B]/14 disabled:opacity-55"
              >
                <Sparkles className="h-3.5 w-3.5" />
                试用当前动作示例图
              </button>
            )}

            <label className="pressable inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#102626]/12 bg-white px-3 py-1.5 text-xs font-semibold text-[#0f2322] transition hover:border-[#176C6B]/40 hover:text-[#176C6B]">
              <ImagePlus className="h-3.5 w-3.5 text-[#176C6B]" />
              选照片
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageFileChange}
                disabled={isBusy}
              />
            </label>

            <label className="pressable inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#102626]/12 bg-white px-3 py-1.5 text-xs font-semibold text-[#0f2322] transition hover:border-[#176C6B]/40 hover:text-[#176C6B]">
              <Video className="h-3.5 w-3.5 text-[#C4633F]" />
              选短视频
              <input
                type="file"
                accept="video/*"
                className="hidden"
                onChange={handleVideoFileChange}
                disabled={isBusy}
              />
            </label>
          </div>
        </div>

        {mode === 'lab' && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {POSE_SAMPLES.map((sample) => {
              const active = activeSampleId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleSelectSample(sample)}
                  className={`pressable inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-55 ${
                    active
                      ? 'border-[#176C6B] bg-[#176C6B] text-white shadow-xs'
                      : 'border-[#102626]/10 bg-[#f1f5f4] text-[#3a4b4a] hover:border-[#176C6B]/35 hover:bg-white hover:text-[#176C6B]'
                  }`}
                >
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-[#176C6B]'
                    }`}
                  >
                    {sample.tagZh}
                  </span>
                  <span>{sample.titleZh}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 视频抽帧控制栏（仅当前源为视频时显示） */}
      {sourceType === 'video' && sourceUrl && (
        <div className="rounded-2xl border border-[#102626]/10 bg-[#fafdfc] p-3.5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0f2322]">
              <Film className="h-3.5 w-3.5 text-[#C4633F]" />
              视频定帧与单帧姿态测量
            </span>
            <span className="tabular-nums text-[11px] font-semibold text-[#647877]">
              {formatSeconds(videoCurrentTime)} / {formatSeconds(videoDuration)}
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#102626]/10 bg-[#0f2322]">
            <video
              ref={videoRef}
              src={sourceUrl}
              playsInline
              muted
              crossOrigin="anonymous"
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
              onTimeUpdate={(e) => {
                setVideoCurrentTime(e.currentTarget.currentTime || 0);
              }}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
              onError={() => {
                pendingInitialVideoAnalyzeRef.current = false;
                setIsPlaying(false);
                setStatus('error');
                setErrorMessage('该视频格式暂不支持当前浏览器解码或文件已损坏，请换用常见 H.264 MP4 / WebM 短视频或改用照片分析。');
              }}
              className="max-h-[240px] w-full object-contain"
            />
          </div>

          <div className="space-y-2.5">
            <input
              type="range"
              aria-label="视频时间轴定位"
              min={0}
              max={Math.max(videoDuration, 0.1)}
              step={0.05}
              value={Math.min(videoCurrentTime, Math.max(videoDuration, 0.1))}
              onChange={(e) => seekVideoTo(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-[#176C6B]"
            />

            <div
              className={`flex flex-wrap gap-2 ${
                isMobileUi ? 'items-stretch justify-between' : 'items-center justify-between'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="pressable inline-flex items-center gap-1 rounded-xl border border-[#102626]/12 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0f2322] hover:border-[#176C6B]/35"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {isPlaying ? '暂停' : '播放'}
                </button>
                <button
                  type="button"
                  onClick={() => seekVideoTo(videoCurrentTime - 0.1)}
                  className="pressable rounded-xl border border-[#102626]/12 bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums text-[#3a4b4a] hover:border-[#176C6B]/35"
                >
                  −0.1s
                </button>
                <button
                  type="button"
                  onClick={() => seekVideoTo(videoCurrentTime + 0.1)}
                  className="pressable rounded-xl border border-[#102626]/12 bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums text-[#3a4b4a] hover:border-[#176C6B]/35"
                >
                  +0.1s
                </button>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void analyzeCurrentVideoFrame()}
                className="pressable inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#176C6B] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#125655] disabled:opacity-55"
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Activity className="h-3.5 w-3.5" />
                )}
                分析当前帧
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 画布与滑帘对照主舞台 */}
      <div className="rounded-2xl border border-[#102626]/10 bg-[#fafdfc] p-3.5 shadow-xs space-y-3">
        <div
          className={`flex gap-2 ${
            isMobileUi ? 'flex-col items-stretch' : 'flex-row items-center justify-between'
          }`}
        >
          <SlidingSegmentedControl
            size="sm"
            fullWidth={isMobileUi}
            value={viewMode}
            onChange={(val) => {
              if (val === 'curtain' && !canCurtain) return;
              setViewMode(val as ViewMode);
            }}
            disabled={!canCurtain}
            options={[
              { value: 'canvas', label: 'AI 骨骼画布' },
              { value: 'curtain', label: '原图 / 标注滑帘对照' },
            ]}
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#647877]">
              <Layers className="h-3.5 w-3.5" />
              图层
            </span>
            {LAYER_TOGGLES.map((item) => {
              const active = overlayOptions[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleLayer(item.key)}
                  aria-pressed={active}
                  className={`pressable rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'border-[#176C6B]/30 bg-[#176C6B]/12 text-[#176C6B]'
                      : 'border-[#102626]/10 bg-[#f1f5f4] text-[#647877] hover:text-[#0f2322]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 首次推理前/空闲引导态 */}
        {status === 'idle' && !detection && (
          <div className="rounded-2xl border border-dashed border-[#176C6B]/30 bg-[#f1f5f4]/70 px-4 py-8 text-center">
            <Activity className="mx-auto h-7 w-7 text-[#176C6B]" />
            <p className="mt-2 text-xs font-bold text-[#0f2322]">
              {sourceType === 'video'
                ? '请拖动上方视频进度条定帧，再点击「分析当前帧」'
                : '请选择上方动作示例图或上传本地照片 / 短视频开始分析'}
            </p>
            <p className="mt-1 text-[11px] text-[#647877]">
              首次使用需初始化端侧 AI 模型（约 2–4 秒），加载完成后即可离线分析，全程不上传原始影像。
            </p>
          </div>
        )}

        {/* 加载/推理状态条 */}
        {(status === 'loading-model' || status === 'analyzing') && (
          <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-[#176C6B]/20 bg-[#176C6B]/6 px-4 py-6 text-xs font-semibold text-[#176C6B]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>
              {status === 'loading-model'
                ? '正在初始化端侧 AI 模型（约 2–4 秒），请稍候…'
                : '正在识别人体 33 个关键点并计算关节角度…'}
            </span>
          </div>
        )}

        {/* 错误提示卡片 */}
        {status === 'error' && errorMessage && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p className="font-bold">分析未完成</p>
              <p className="mt-0.5">{errorMessage}</p>
            </div>
          </div>
        )}

        {/* 主画布（始终保留挂载以便随时响应图层重绘与导出） */}
        <div
          className={
            viewMode === 'canvas' && detection
              ? 'overflow-hidden rounded-2xl border border-[#102626]/10 bg-[#0f2322]/5'
              : 'hidden'
          }
        >
          <canvas
            ref={canvasRef}
            className="max-h-[420px] w-full rounded-2xl object-contain"
          />
        </div>

        {/* 原图 / 标注滑帘对照视图 */}
        {viewMode === 'curtain' && canCurtain && originalDataUrl && annotatedDataUrl && (
          <ImageCompareCurtain
            startSrc={originalDataUrl}
            finishSrc={annotatedDataUrl}
            title={report?.presetTitle || movementTitle || '姿态分析'}
            startLabel="原始画面"
            finishLabel="AI 骨骼标注"
            caption="按住滑帘左右拖动，直观对比原始画面与 AI 骨骼及角度标注"
            aspectClassName="aspect-[4/3] max-h-[420px]"
            imageFit="contain"
          />
        )}
      </div>

      {/* 端侧运行指标 + 关节角度卡片 + 操作栏 */}
      {detection && report && (
        <div className="space-y-3 rounded-2xl border border-[#102626]/10 bg-[#fafdfc] p-3.5 shadow-xs">
          {mode === 'lab' && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#102626]/8 bg-[#f1f5f4] px-3 py-2 text-[11px] font-semibold text-[#3a4b4a] tabular-nums">
              <span>推理后端：{detection.delegate === 'GPU' ? 'WebGL GPU' : 'CPU 降级'}</span>
              <span className="text-[#102626]/25">·</span>
              <span>耗时：{Math.round(detection.inferenceMs)} ms</span>
              <span className="text-[#102626]/25">·</span>
              <span>检出关键点：{detection.visibleCount}/33</span>
              <span className="text-[#102626]/25">·</span>
              <span>平均置信度：{Math.round(detection.avgVisibility * 100)}%</span>
            </div>
          )}

          {!report.detected ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/75 p-4 text-xs text-amber-900">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div className="space-y-1">
                  <p className="font-bold">未检测到完整人体关键点</p>
                  <p className="leading-relaxed text-amber-800">
                    未检测到完整人体关键点，请尝试正/侧面全身清晰画面或更换内置示例图。
                  </p>
                  <p className="text-[11px] text-amber-700">{report.cameraHint}</p>
                </div>
              </div>
            </div>
          ) : (
            <div className={isMobileUi ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-2 gap-3'}>
              {report.metrics.map((metric) => (
                <div
                  key={metric.id}
                  className={`rounded-2xl border p-3 transition ${METRIC_CARD_ACCENT[metric.status]}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-[#0f2322]">{metric.label}</span>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                        METRIC_STATUS_BADGE[metric.status]
                      }`}
                    >
                      {metric.statusLabel}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-2">
                    <span className="tabular-nums text-xl font-extrabold tracking-tight text-[#0f2322]">
                      {metric.displayValue}
                    </span>
                    <span className="text-[11px] font-medium text-[#647877]">
                      {metric.referenceText}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#3a4b4a]">{metric.note}</p>
                </div>
              ))}
            </div>
          )}

          {/* 中文观察摘要与临床免责提示 */}
          <div className="rounded-xl border border-[#102626]/8 bg-[#f1f5f4] p-3 space-y-1.5">
            <p className="text-[11px] font-bold text-[#0f2322]">中文观察摘要预览</p>
            <p className="text-xs leading-relaxed text-[#3a4b4a] select-text">
              {report.summaryText}
            </p>
            <p className="text-[11px] text-[#647877]">{report.disclaimer}</p>
          </div>

          {/* 操作按钮栏 */}
          {mode === 'lab' ? (
            <div
              className={`flex gap-2.5 pt-1 ${
                isMobileUi ? 'flex-col' : 'flex-row items-center justify-end'
              }`}
            >
              <button
                type="button"
                onClick={handleCopySummary}
                className="pressable inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#102626]/14 bg-white px-3.5 py-2 text-xs font-bold text-[#0f2322] transition hover:border-[#176C6B]/40 hover:text-[#176C6B]"
              >
                {copiedSummary ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    已复制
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
                onClick={handleDownloadJpeg}
                className="pressable inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#176C6B] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#125655]"
              >
                <Download className="h-3.5 w-3.5" />
                下载标注图（JPEG）
              </button>
            </div>
          ) : (
            <div
              className={`flex gap-3 pt-1 ${
                isMobileUi ? 'flex-col items-stretch' : 'flex-row items-center justify-between'
              }`}
            >
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#3a4b4a]">
                <input
                  type="checkbox"
                  checked={appendNote}
                  onChange={(e) => setAppendNote(e.target.checked)}
                  className="h-4 w-4 rounded border-[#102626]/25 accent-[#176C6B]"
                />
                <span>同时将角度摘要追加到观察备注</span>
              </label>

              <div className={`flex flex-col gap-1 ${isMobileUi ? 'items-stretch' : 'items-end'}`}>
                <button
                  type="button"
                  disabled={!canSaveAssessment}
                  onClick={() => void handleSaveToAssessment()}
                  className="pressable inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#176C6B] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#125655] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  {saving ? '正在保存标注图…' : '保存标注图到当前动作'}
                </button>
                {!canSaveAssessment && !saving && (
                  <span className="text-[11px] text-[#647877]">
                    需先成功检出人体关键点后方可保存标注图
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 尚未有任何 detection 时在评估模式下也给出清晰禁用保存提示 */}
      {mode === 'assessment' && !detection && (
        <div
          className={`flex gap-3 rounded-2xl border border-[#102626]/10 bg-[#fafdfc] p-3.5 shadow-xs ${
            isMobileUi ? 'flex-col items-stretch' : 'flex-row items-center justify-between'
          }`}
        >
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#3a4b4a]">
            <input
              type="checkbox"
              checked={appendNote}
              onChange={(e) => setAppendNote(e.target.checked)}
              className="h-4 w-4 rounded border-[#102626]/25 accent-[#176C6B]"
            />
            <span>同时将角度摘要追加到观察备注</span>
          </label>
          <div className="flex flex-col items-stretch gap-1">
            <button
              type="button"
              disabled
              className="inline-flex cursor-not-allowed items-center justify-center gap-1.5 rounded-xl bg-[#176C6B] px-4 py-2.5 text-xs font-bold text-white opacity-45"
            >
              <Save className="h-3.5 w-3.5" />
              保存标注图到当前动作
            </button>
            <span className="text-[11px] text-[#647877]">请先完成姿态分析后再保存标注图</span>
          </div>
        </div>
      )}
    </div>
  );
};
