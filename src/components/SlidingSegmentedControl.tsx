import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
  subLabel?: string;
  badge?: string | number;
  tone?: 'teal' | 'emerald' | 'amber' | 'rose' | 'clay';
}

interface Props<T extends string = string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  dark?: boolean;
  fullWidth?: boolean;
  disabled?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<SegmentOption['tone']>, string> = {
  teal: 'bg-[#176C6B] shadow-[0_6px_16px_-6px_rgba(23,108,107,0.55)]',
  emerald: 'bg-[#1f7a5c] shadow-[0_6px_16px_-6px_rgba(31,122,92,0.55)]',
  amber: 'bg-amber-600 shadow-[0_6px_16px_-6px_rgba(217,119,6,0.55)]',
  rose: 'bg-rose-600 shadow-[0_6px_16px_-6px_rgba(225,29,72,0.55)]',
  clay: 'bg-[#C4633F] shadow-[0_6px_16px_-6px_rgba(196,99,63,0.55)]',
};

const DARK_TONE_CLASSES: Record<NonNullable<SegmentOption['tone']>, string> = {
  teal: 'bg-[#2FD3C5] shadow-[0_6px_16px_-6px_rgba(47,211,197,0.45)]',
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-500',
  clay: 'bg-[#E58A63]',
};

export function SlidingSegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  size = 'md',
  dark = false,
  fullWidth = false,
  disabled = false,
  className = '',
}: Props<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measure = useCallback(() => {
    const activeBtn = btnRefs.current[value];
    if (!activeBtn) {
      setIndicator((prev) => ({ ...prev, ready: false }));
      return;
    }
    setIndicator({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
      ready: activeBtn.offsetWidth > 0,
    });
  }, [value]);

  useLayoutEffect(() => {
    measure();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(container);
    return () => ro.disconnect();
  }, [measure, options.length]);

  const activeOption = options.find((o) => o.value === value);
  const tone = activeOption?.tone || 'teal';
  const pillBg = dark ? DARK_TONE_CLASSES[tone] : TONE_CLASSES[tone];

  return (
    <div
      ref={containerRef}
      role="tablist"
      className={`relative inline-flex items-center rounded-2xl border p-1 select-none ${
        fullWidth ? 'w-full' : ''
      } ${
        dark
          ? 'border-white/12 bg-white/8'
          : 'border-[#102626]/8 bg-[#e6eeec]/85'
      } ${disabled ? 'opacity-60 pointer-events-none' : ''} ${className}`}
    >
      {/* Animated Sliding Spring Capsule */}
      {indicator.ready && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-1 top-1 rounded-xl ${pillBg}`}
          style={{
            width: `${indicator.width}px`,
            transform: `translate3d(${indicator.left - 4}px, 0, 0)`,
            left: '4px',
            transition:
              'transform 340ms cubic-bezier(0.22, 1.25, 0.36, 1), width 300ms cubic-bezier(0.22, 1, 0.36, 1), background-color 220ms ease',
          }}
        />
      )}

      {options.map((opt) => {
        const active = opt.value === value;
        const textActive = dark
          ? tone === 'rose' || tone === 'clay'
            ? 'text-white'
            : 'text-[#0f2322]'
          : 'text-white';
        const textIdle = dark ? 'text-teal-100/80 hover:text-white' : 'text-[#3a4b4a] hover:text-[#0f2322]';

        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[opt.value] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={`pressable relative z-10 flex items-center justify-center gap-1.5 rounded-xl font-semibold whitespace-nowrap transition-colors duration-200 ${
              fullWidth ? 'flex-1' : ''
            } ${size === 'sm' ? 'min-h-[34px] px-2.5 py-1 text-xs' : 'min-h-[42px] px-3.5 py-2 text-xs sm:text-sm'} ${
              active ? textActive : textIdle
            }`}
          >
            <span>{opt.label}</span>
            {opt.subLabel && (
              <span className={`text-[10px] font-normal ${active ? 'opacity-90' : 'opacity-65'}`}>
                {opt.subLabel}
              </span>
            )}
            {opt.badge !== undefined && opt.badge !== '' && (
              <span
                className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  active
                    ? dark
                      ? 'bg-[#0f2322]/15 text-[#0f2322]'
                      : 'bg-white/20 text-white'
                    : dark
                    ? 'bg-white/12 text-teal-100'
                    : 'bg-[#102626]/8 text-[#3a4b4a]'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
