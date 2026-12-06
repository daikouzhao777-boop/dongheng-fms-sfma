import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { usePhonePreview } from './PhonePreviewShell';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  maxHeight?: string;
  allowExpand?: boolean;
  children: React.ReactNode;
}

function createVelocityTracker(windowMs = 100) {
  const samples: Array<[number, number]> = [];
  return {
    reset() {
      samples.length = 0;
    },
    push(y: number) {
      samples.push([performance.now(), y]);
      while (samples.length > 10) samples.shift();
    },
    get(): number {
      if (samples.length < 2) return 0;
      const last = samples[samples.length - 1];
      let idx = samples.length - 2;
      while (idx > 0 && last[0] - samples[idx][0] < windowMs) {
        idx--;
      }
      const dt = last[0] - samples[idx][0];
      return dt > 0 ? (last[1] - samples[idx][1]) / dt : 0;
    },
  };
}

export const BottomSheet: React.FC<Props> = ({
  open,
  onClose,
  title,
  subtitle,
  maxHeight = '86%',
  allowExpand = false,
  children,
}) => {
  const sheetId = useId();
  const { isMobileUi, isFramedDesktop, portalContainer, setSheetDepth } = usePhonePreview();

  const [shouldRender, setShouldRender] = useState(open);
  const [entered, setEntered] = useState(open);
  const [expanded, setExpanded] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);
  const startYRef = useRef(0);
  const pointerIdRef = useRef<number | null>(null);
  const trackerRef = useRef(createVelocityTracker(100));

  useEffect(() => {
    setSheetDepth(sheetId, open);
    return () => setSheetDepth(sheetId, false);
  }, [open, sheetId, setSheetDepth]);

  useEffect(() => {
    if (open) {
      setShouldRender(true);
      setExpanded(false);
      setDragY(0);
      setIsDragging(false);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setEntered(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    } else {
      setEntered(false);
      setIsDragging(false);
      setDragY(0);
      const timer = window.setTimeout(() => setShouldRender(false), 300);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!shouldRender || !portalContainer) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isMobileUi) return;
    if ((e.target as HTMLElement)?.closest('button')) return;
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    startYRef.current = e.clientY;
    trackerRef.current.reset();
    trackerRef.current.push(e.clientY);
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || pointerIdRef.current !== e.pointerId) return;
    const rawDy = e.clientY - startYRef.current;
    trackerRef.current.push(e.clientY);
    if (rawDy >= 0) {
      setDragY(rawDy);
    } else if (allowExpand && !expanded) {
      setDragY(Math.max(-96, rawDy));
    } else {
      // Upward overrun damping
      setDragY(-Math.min(24, Math.abs(rawDy) * 0.25));
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setIsDragging(false);
    const dy = e.clientY - startYRef.current;
    const v = trackerRef.current.get();
    const panelHeight = panelRef.current?.offsetHeight || 460;

    if (dy < 0 && allowExpand && !expanded && (-dy > 48 || v < -0.45)) {
      setExpanded(true);
      setDragY(0);
      return;
    }

    if (dy > panelHeight / 3 || v > 0.55) {
      if (allowExpand && expanded && dy < panelHeight * 0.58 && v < 0.9) {
        setExpanded(false);
        setDragY(0);
      } else {
        setDragY(0);
        onClose();
      }
      return;
    }

    setDragY(0);
  };

  const positionClass = isFramedDesktop ? 'absolute inset-0' : 'fixed inset-0';
  const resolvedMaxHeight = allowExpand
    ? expanded
      ? '92%'
      : '64%'
    : maxHeight;

  const content = isMobileUi ? (
    <div
      className={`${positionClass} pointer-events-auto z-50 flex flex-col justify-end`}
      role="dialog"
      aria-modal="true"
      aria-label={title || '详情抽屉'}
    >
      {/* Backdrop Scrim */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-[#0f2322]/32 transition-opacity duration-300"
        style={{ opacity: entered ? Math.max(0.15, 1 - dragY / 500) : 0 }}
      />

      {/* Draggable Sheet */}
      <div
        ref={panelRef}
        className="relative z-10 flex w-full flex-col overflow-hidden rounded-t-[26px] border-t border-white/60 bg-[#fafdfc] shadow-[0_-20px_50px_-18px_rgba(15,35,34,0.34)]"
        style={{
          maxHeight: resolvedMaxHeight,
          transform: entered ? `translate3d(0, ${dragY}px, 0)` : 'translate3d(0, 102%, 0)',
          transition: isDragging
            ? 'none'
            : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), max-height 320ms cubic-bezier(0.22, 1, 0.36, 1)',
          paddingBottom: isFramedDesktop ? '18px' : 'calc(env(safe-area-inset-bottom) + 16px)',
        }}
      >
        {/* Drag Handle + Header */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          style={{ touchAction: 'none' }}
          className="shrink-0 cursor-grab select-none border-b border-[#102626]/6 bg-[#fafdfc]/95 px-5 pb-3 pt-2.5 backdrop-blur-md active:cursor-grabbing"
        >
          <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-[#0f2322]/22" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {title && <h3 className="truncate text-base font-bold text-[#0f2322]">{title}</h3>}
              {subtitle && <p className="mt-0.5 truncate text-xs text-[#647877]">{subtitle}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {allowExpand && (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="pressable flex h-8 w-8 items-center justify-center rounded-full bg-[#f1f5f4] text-[#3a4b4a] hover:bg-[#e3ecea]"
                  aria-label={expanded ? '收起半屏' : '展开全屏'}
                >
                  {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="pressable flex h-8 w-8 items-center justify-center rounded-full bg-[#f1f5f4] text-[#3a4b4a] hover:bg-[#e3ecea]"
                aria-label="关闭"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  ) : (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title || '详情窗口'}
    >
      <div
        onClick={onClose}
        className="absolute inset-0 bg-[#0f2322]/45 backdrop-blur-xs transition-opacity duration-200"
        style={{ opacity: entered ? 1 : 0 }}
      />
      <div
        className="relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] border border-[#102626]/10 bg-[#fafdfc] shadow-2xl transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          opacity: entered ? 1 : 0,
          transform: entered ? 'scale(1) translateY(0)' : 'scale(0.95) translateY(10px)',
        }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#102626]/8 px-6 py-4">
          <div className="min-w-0">
            {title && <h3 className="truncate text-lg font-bold text-[#0f2322]">{title}</h3>}
            {subtitle && <p className="mt-0.5 truncate text-xs text-[#647877]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-[#f1f5f4] text-[#3a4b4a] hover:bg-[#e4ecea]"
            aria-label="关闭"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );

  return createPortal(content, portalContainer);
};
