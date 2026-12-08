import React, { useEffect, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import type { PoseDetectionOutput } from '../lib/poseEngine';
import type { PoseAnalysisReport } from '../lib/poseMetrics';
import { renderPoseToCanvas, type PoseOverlayOptions } from '../lib/poseRenderer';

export interface LiveCanvasCurtainProps {
  /** 原始底图 URL（图片源） */
  imageSrc?: string | null;
  /** 可选同步绘制底图与叠加层的源（未传 imageSrc 时使用） */
  sourceElement?: CanvasImageSource | null;
  sourceWidth: number;
  sourceHeight: number;
  detection: PoseDetectionOutput;
  report: PoseAnalysisReport;
  overlayOptions?: Partial<PoseOverlayOptions>;
  title?: string;
  startLabel?: string;
  finishLabel?: string;
  caption?: string;
  aspectClassName?: string;
  initialPercent?: number;
  /** 仅首次挂起时沿脊柱描边点亮动画 */
  animateReveal?: boolean;
  /** 视觉风格：darkroom 用于光学暗房，minimal 用于极简无框融色欢迎页 */
  variant?: 'darkroom' | 'minimal';
  /** 图像填充方式（使用 cover 时建议将容器保持接近原图比例以确保骨骼 1:1 对齐） */
  imageFit?: 'contain' | 'cover';
  /** 隐藏左右漂浮药丸角标与底部 caption */
  hideLabels?: boolean;
  onPercentChange?: (percent: number) => void;
}

/**
 * 零 Base64 硬件加速原图/标注对照滑帘：
 * 底层展示原始画面，顶层直接挂载实时渲染的标注 <canvas> 并通过 CSS clip-path 裁剪，
 * 彻底消除每次切换图层或预设时同步调用 canvas.toDataURL() 导致的卡顿。
 */
export const LiveCanvasCurtain: React.FC<LiveCanvasCurtainProps> = ({
  imageSrc,
  sourceElement = null,
  sourceWidth,
  sourceHeight,
  detection,
  report,
  overlayOptions,
  title = '姿态分析',
  startLabel = '原始画面',
  finishLabel = 'AI 骨骼量角器',
  caption = '按住激光中线左右拖动，实时对照原始画面与生物力学量角器叠加',
  aspectClassName = 'aspect-[4/3]',
  initialPercent = 54,
  animateReveal = false,
  variant = 'darkroom',
  imageFit = 'contain',
  hideLabels = false,
  onPercentChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement>(null);
  const [percent, setPercent] = useState(initialPercent);
  const [dragging, setDragging] = useState(false);
  const [revealProgress, setRevealProgress] = useState(() => (animateReveal ? 0.15 : 1));

  // 首屏骨骼描边渐进点亮（尊重 prefers-reduced-motion）
  useEffect(() => {
    if (!animateReveal) {
      setRevealProgress(1);
      return;
    }
    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      setRevealProgress(1);
      return;
    }

    let rafId = 0;
    const startTs = performance.now();
    const duration = 450;
    const tick = (now: number) => {
      const p = Math.min(1, (now - startTs) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setRevealProgress(eased);
      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animateReveal, detection]);

  // 无 imageSrc 时把冻结快照绘到底层 Canvas（同样零 Base64）
  useEffect(() => {
    if (imageSrc || !sourceElement || !baseCanvasRef.current) return;
    const canvas = baseCanvasRef.current;
    const w = Math.max(1, Math.round(sourceWidth));
    const h = Math.max(1, Math.round(sourceHeight));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(sourceElement, 0, 0, w, h);
    }
  }, [imageSrc, sourceElement, sourceWidth, sourceHeight]);

  // 顶层叠加 Canvas 直接重绘矢量骨骼与量角器（< 0.5ms）
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    renderPoseToCanvas(
      canvas,
      null,
      sourceWidth,
      sourceHeight,
      detection,
      report,
      {
        ...overlayOptions,
        transparentBackdrop: true,
        revealProgress,
      }
    );
  }, [sourceWidth, sourceHeight, detection, report, overlayOptions, revealProgress]);

  const updatePercent = (nextRaw: number) => {
    const clamped = Math.min(96, Math.max(4, nextRaw));
    setPercent(clamped);
    onPercentChange?.(clamped);
  };

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const next = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    updatePercent(next);
  };

  const ratioStyle =
    sourceWidth > 0 && sourceHeight > 0
      ? { aspectRatio: `${sourceWidth} / ${sourceHeight}` }
      : undefined;

  const isMinimal = variant === 'minimal';
  const fitClass = imageFit === 'cover' ? 'object-cover' : 'object-contain';

  return (
    <div className={hideLabels ? '' : 'space-y-2'}>
      <div
        ref={containerRef}
        role="slider"
        tabIndex={0}
        aria-label={`${title} 滑帘对照比例`}
        aria-valuemin={4}
        aria-valuemax={96}
        aria-valuenow={Math.round(percent)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            updatePercent(percent - 5);
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            updatePercent(percent + 5);
          }
        }}
        style={{ touchAction: 'pan-y', ...ratioStyle }}
        onPointerDown={(e) => {
          setDragging(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (dragging) updateFromClientX(e.clientX);
        }}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        className={`relative mx-auto w-full ${aspectClassName} cursor-ew-resize overflow-hidden select-none focus:outline-none ${
          isMinimal
            ? 'rounded-[28px] border border-[#102626]/6 bg-[#ecefed] focus:ring-2 focus:ring-[#176C6B]/30'
            : 'rounded-2xl border border-[#2fd3c5]/20 bg-[#081313] focus:ring-2 focus:ring-[#2fd3c5]/50'
        }`}
      >
        {/* 底层：原始影像（左侧露出） */}
        {imageSrc ? (
          <img
            src={imageSrc}
            alt={`${title} ${startLabel}`}
            className={`h-full w-full ${fitClass}`}
            draggable={false}
          />
        ) : (
          <canvas
            ref={baseCanvasRef}
            className={`h-full w-full ${fitClass}`}
          />
        )}

        {/* 顶层：实时硬件加速矢量骨骼与量角器叠加层（右侧露出，零 Base64） */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            clipPath: `inset(0 0 0 ${percent.toFixed(2)}%)`,
          }}
        >
          <canvas
            ref={overlayCanvasRef}
            className={`h-full w-full ${fitClass}`}
          />
        </div>

        {/* 左右角标 */}
        {!hideLabels && (
          <>
            <span className="pointer-events-none absolute left-3 top-3 rounded-lg border border-white/15 bg-[#081313]/78 px-2.5 py-1 text-[11px] font-semibold text-white/90 backdrop-blur-md">
              {startLabel}
            </span>
            <span className="pointer-events-none absolute right-3 top-3 rounded-lg border border-[#2fd3c5]/35 bg-[#0f2322]/85 px-2.5 py-1 text-[11px] font-semibold text-[#2fd3c5] backdrop-blur-md">
              {finishLabel}
            </span>
          </>
        )}

        {/* 中线与拖动手柄 */}
        <div
          className={
            isMinimal
              ? 'pointer-events-none absolute inset-y-0 w-[1.5px] bg-white/90 shadow-[0_0_12px_rgba(15,35,34,0.22)]'
              : 'pointer-events-none absolute inset-y-0 w-0.5 bg-[#2fd3c5] shadow-[0_0_16px_rgba(47,211,197,0.95)]'
          }
          style={{ left: `${percent}%` }}
        >
          <div
            className={`absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full transition-transform ${
              isMinimal
                ? 'h-[34px] w-[34px] border border-[#102626]/10 bg-white/92 text-[#0f2322] shadow-[0_6px_20px_-6px_rgba(15,35,34,0.28)] backdrop-blur-md'
                : 'h-9 w-9 border-2 border-[#2fd3c5] bg-[#081313]/92 text-[#2fd3c5] shadow-[0_0_20px_rgba(47,211,197,0.55)]'
            } ${dragging ? 'scale-110' : 'scale-100'}`}
          >
            <MoveHorizontal className={isMinimal ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
          </div>
        </div>
      </div>

      {!hideLabels && caption && (
        <p className="text-center text-[11px] text-[#7ea19f]">{caption}</p>
      )}
    </div>
  );
};
