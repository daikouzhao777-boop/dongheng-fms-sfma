import React, { useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';

interface Props {
  startSrc: string;
  finishSrc: string;
  title: string;
  startLabel?: string;
  finishLabel?: string;
  caption?: string;
  aspectClassName?: string;
  imageFit?: 'cover' | 'contain';
}

export const ImageCompareCurtain: React.FC<Props> = ({
  startSrc,
  finishSrc,
  title,
  startLabel = '起始姿势',
  finishLabel = '完成姿势',
  caption = '按住滑帘左右拖动，实时对照「起始姿势 ↔ 完成姿势」关节位移轨迹',
  aspectClassName = 'aspect-[4/3]',
  imageFit = 'cover',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [percent, setPercent] = useState(50);
  const [dragging, setDragging] = useState(false);

  const imgFitClass = imageFit === 'contain' ? 'object-contain' : 'object-cover';

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const next = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setPercent(Math.min(96, Math.max(4, next)));
  };

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        style={{ touchAction: 'pan-y' }}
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
        className={`relative ${aspectClassName} w-full cursor-ew-resize overflow-hidden rounded-2xl border border-[#102626]/10 bg-[#dde5e3] select-none`}
      >
        {/* Base Layer: Finish Pose */}
        <img
          src={finishSrc}
          alt={`${title} ${finishLabel}`}
          className={`h-full w-full ${imgFitClass}`}
          draggable={false}
        />

        {/* Top Clipped Layer: Start Pose */}
        <div
          className="absolute inset-0"
          style={{
            clipPath: `inset(0 ${(100 - percent).toFixed(2)}% 0 0)`,
          }}
        >
          <img
            src={startSrc}
            alt={`${title} ${startLabel}`}
            className={`h-full w-full ${imgFitClass}`}
            draggable={false}
          />
        </div>

        {/* Labels */}
        <span className="pointer-events-none absolute left-3 top-3 rounded-lg bg-[#0f2322]/78 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
          {startLabel}
        </span>
        <span className="pointer-events-none absolute right-3 top-3 rounded-lg bg-[#176C6B]/88 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
          {finishLabel}
        </span>

        {/* Divider Line & Draggable Handle */}
        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/95 shadow-[0_0_12px_rgba(15,35,34,0.45)]"
          style={{ left: `${percent}%` }}
        >
          <div className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#176C6B] text-white shadow-lg">
            <MoveHorizontal className="h-4 w-4" />
          </div>
        </div>
      </div>

      {caption && <p className="text-center text-[11px] text-[#647877]">{caption}</p>}
    </div>
  );
};
