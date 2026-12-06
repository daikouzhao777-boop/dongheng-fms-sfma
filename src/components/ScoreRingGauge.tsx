import React, { useEffect, useId, useState } from 'react';

interface Props {
  score: number | null;
  max?: number;
  size?: number;
  strokeWidth?: number;
  theme?: 'dark' | 'light';
  delta?: number | null;
  label?: string;
}

export const ScoreRingGauge: React.FC<Props> = ({
  score,
  max = 21,
  size = 76,
  strokeWidth = 6.5,
  theme = 'dark',
  delta = null,
  label,
}) => {
  const uid = useId();
  const isDark = theme === 'dark';
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const targetRatio = score === null ? 0 : Math.min(1, Math.max(0, score / max));

  const [animatedRatio, setAnimatedRatio] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return targetRatio;
    }
    return 0;
  });
  const [displayScore, setDisplayScore] = useState<number | null>(score);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setAnimatedRatio(targetRatio);
      setDisplayScore(score);
      return;
    }

    const startRatio = animatedRatio;
    const endRatio = targetRatio;
    const endScore = score ?? 0;
    const startScore = displayScore ?? 0;
    const duration = 640;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      setAnimatedRatio(startRatio + (endRatio - startRatio) * eased);
      if (score !== null) {
        setDisplayScore(Math.round(startScore + (endScore - startScore) * eased));
      } else {
        setDisplayScore(null);
      }
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score, max]);

  const offset = circumference * (1 - animatedRatio);
  const lowRisk = score !== null && score <= 14;

  return (
    <div className="inline-flex flex-col items-center gap-1">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <defs>
            <linearGradient id={`ring-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop
                offset="0%"
                stopColor={lowRisk ? '#E58A63' : isDark ? '#5eead4' : '#2FD3C5'}
              />
              <stop
                offset="100%"
                stopColor={lowRisk ? '#C4633F' : isDark ? '#2FD3C5' : '#176C6B'}
              />
            </linearGradient>
          </defs>

          {/* Track Ring */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={isDark ? 'rgba(255,255,255,0.14)' : 'rgba(16,38,38,0.1)'}
            strokeWidth={strokeWidth}
          />

          {/* Animated Progress Arc */}
          {score !== null && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={`url(#ring-${uid})`}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={offset}
            />
          )}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center leading-none">
          <span
            className={`tabular-nums font-extrabold tracking-tight ${
              size >= 80 ? 'text-2xl' : 'text-lg'
            } ${isDark ? 'text-white' : 'text-[#0f2322]'}`}
          >
            {displayScore ?? '--'}
          </span>
          <span className={`tabular-nums mt-0.5 text-[10px] font-semibold ${isDark ? 'text-teal-200/75' : 'text-[#647877]'}`}>
            /{max}
          </span>
        </div>
      </div>

      {delta !== null && delta !== undefined && (
        <span
          className={`tabular-nums rounded-full px-2 py-0.5 text-[10px] font-bold leading-tight ${
            delta > 0
              ? isDark
                ? 'bg-emerald-400/20 text-emerald-200'
                : 'bg-emerald-100 text-emerald-800'
              : delta < 0
              ? isDark
                ? 'bg-rose-400/20 text-rose-200'
                : 'bg-rose-100 text-rose-700'
              : isDark
              ? 'bg-white/12 text-teal-100'
              : 'bg-slate-200 text-slate-700'
          }`}
        >
          {delta > 0 ? `+${delta} 分` : delta === 0 ? '持平' : `${delta} 分`}
        </span>
      )}

      {label && (
        <span className={`text-[10px] font-medium ${isDark ? 'text-teal-200/75' : 'text-[#647877]'}`}>
          {label}
        </span>
      )}
    </div>
  );
};
