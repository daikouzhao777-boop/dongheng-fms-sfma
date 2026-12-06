import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FmsItemRecord, FmsMovementCode } from '../types';
import { FMS_MOVEMENTS } from '../data/fmsConfig';

interface Props {
  items: FmsItemRecord[];
  previousItems?: FmsItemRecord[];
  theme?: 'dark' | 'light';
  onSelectAxis?: (code: FmsMovementCode) => void;
  compact?: boolean;
}

const SHORT_LABELS: Record<FmsMovementCode, string> = {
  DEEP_SQUAT: '深蹲',
  HURDLE_STEP: '跨栏步',
  INLINE_LUNGE: '弓箭步',
  SHOULDER_MOBILITY: '肩灵活',
  ASLR: '直腿抬',
  TRUNK_STABILITY_PUSHUP: '俯卧撑',
  ROTARY_STABILITY: '旋转稳',
};

export const FmsRadarChart: React.FC<Props> = ({
  items,
  previousItems = [],
  theme = 'light',
  onSelectAxis,
  compact = false,
}) => {
  const uid = useId();
  const [activeCode, setActiveCode] = useState<FmsMovementCode>('DEEP_SQUAT');
  const [showCompare, setShowCompare] = useState(true);

  const isDark = theme === 'dark';
  const cx = 180;
  const cy = 148;
  const maxR = 88;
  const labelR = 114;

  const currentMap = useMemo(() => new Map(items.map((i) => [i.movement_code, i])), [items]);
  const prevMap = useMemo(() => new Map(previousItems.map((i) => [i.movement_code, i])), [previousItems]);
  const hasPrevious = previousItems.length > 0;

  const targetRadii = useMemo(() => {
    return FMS_MOVEMENTS.map((cfg) => {
      const curr = currentMap.get(cfg.code);
      const currScore = curr?.final_score ?? 0;
      return curr ? ((currScore === 0 ? 0.35 : currScore) / 3) * maxR : 0;
    });
  }, [currentMap, maxR]);

  const [animRadii, setAnimRadii] = useState<number[]>(() => {
    const reduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return reduced ? targetRadii : targetRadii.map((r) => r * 0.28);
  });
  const animRadiiRef = useRef<number[]>(animRadii);
  animRadiiRef.current = animRadii;

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setAnimRadii(targetRadii);
      return;
    }

    const from = [...animRadiiRef.current];
    const to = targetRadii;
    const start = performance.now();
    const duration = 420;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      // Slight subtle overshoot spring settle
      const c4 = (2 * Math.PI) / 4.2;
      const eased =
        t === 1
          ? 1
          : 1 - Math.pow(2, -9 * t) * Math.cos(t * c4);
      const clampedEased = Math.min(1.03, Math.max(0, eased));

      setAnimRadii(to.map((target, idx) => (from[idx] ?? 0) + (target - (from[idx] ?? 0)) * clampedEased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setAnimRadii(to);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [targetRadii]);

  const axes = useMemo(() => {
    const n = FMS_MOVEMENTS.length;
    return FMS_MOVEMENTS.map((cfg, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const curr = currentMap.get(cfg.code);
      const prev = prevMap.get(cfg.code);
      const currScore = curr?.final_score ?? 0;
      const prevScore = prev?.final_score ?? null;
      const isPain = Boolean(curr && (curr.final_score === 0 || curr.clearing_test_result === 'POSITIVE'));
      const isAsym = Boolean(curr?.is_asymmetric);

      const rCurr = animRadii[idx] ?? 0;
      const rPrev = prevScore !== null ? ((prevScore === 0 ? 0.35 : prevScore) / 3) * maxR : 0;

      let textAnchor: 'start' | 'middle' | 'end' = 'middle';
      if (cos > 0.25) textAnchor = 'start';
      else if (cos < -0.25) textAnchor = 'end';

      return {
        cfg,
        angle,
        cos,
        sin,
        curr,
        prev,
        currScore,
        prevScore,
        isPain,
        isAsym,
        xMax: cx + maxR * cos,
        yMax: cy + maxR * sin,
        xLbl: cx + labelR * cos,
        yLbl: cy + labelR * sin + (sin > 0.5 ? 6 : sin < -0.5 ? -2 : 3),
        xCurr: cx + rCurr * cos,
        yCurr: cy + rCurr * sin,
        xPrev: cx + rPrev * cos,
        yPrev: cy + rPrev * sin,
        textAnchor,
      };
    });
  }, [currentMap, prevMap, animRadii, cx, cy, maxR, labelR]);

  const ringPoints = (level: number) => {
    const r = (level / 3) * maxR;
    return axes.map((a) => `${(cx + r * a.cos).toFixed(1)},${(cy + r * a.sin).toFixed(1)}`).join(' ');
  };

  const currentPolygon = axes.map((a) => `${a.xCurr.toFixed(1)},${a.yCurr.toFixed(1)}`).join(' ');
  const prevPolygon =
    hasPrevious && showCompare
      ? axes.map((a) => `${a.xPrev.toFixed(1)},${a.yPrev.toFixed(1)}`).join(' ')
      : '';

  const selectedAxis = axes.find((a) => a.cfg.code === activeCode) || axes[0];

  return (
    <div className="space-y-3">
      {/* Legend + Optional Previous Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className={`inline-flex items-center gap-1.5 font-semibold ${isDark ? 'text-teal-200' : 'text-teal-900'}`}>
            <span className={`h-2.5 w-2.5 rounded-full ${isDark ? 'bg-[#2FD3C5]' : 'bg-[#176C6B]'}`} />
            本次评估
          </span>
          {hasPrevious && (
            <button
              type="button"
              onClick={() => setShowCompare((v) => !v)}
              className={`pressable inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
                showCompare
                  ? isDark
                    ? 'border-[#E58A63]/45 bg-[#E58A63]/14 text-orange-200'
                    : 'border-[#C4633F]/35 bg-[#C4633F]/10 text-[#9d482b]'
                  : isDark
                  ? 'border-white/12 bg-white/5 text-teal-200/60'
                  : 'border-slate-200 bg-white text-slate-400'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full border border-dashed ${
                  showCompare
                    ? isDark
                      ? 'border-[#E58A63] bg-[#E58A63]/45'
                      : 'border-[#C4633F] bg-[#C4633F]/35'
                    : 'border-current opacity-50'
                }`}
              />
              {showCompare ? '上次历史对照' : '显示历史对照'}
            </button>
          )}
        </div>
        <span className={`no-print text-[11px] ${isDark ? 'text-teal-300/70' : 'text-[#647877]'}`}>
          点按节点看细项
        </span>
      </div>

      {/* SVG Dynamic Morphing Radar */}
      <div className="relative">
        <svg
          viewBox="0 0 360 296"
          role="img"
          aria-label="FMS 7 维动作态势雷达图"
          className={compact ? 'mx-auto h-56 w-full' : 'mx-auto h-64 w-full sm:h-72'}
        >
          <defs>
            <radialGradient id={`radar-fill-${uid}`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor={isDark ? '#2FD3C5' : '#2FD3C5'} stopOpacity={isDark ? '0.16' : '0.12'} />
              <stop offset="65%" stopColor={isDark ? '#2FD3C5' : '#176C6B'} stopOpacity={isDark ? '0.34' : '0.26'} />
              <stop offset="100%" stopColor={isDark ? '#5eead4' : '#176C6B'} stopOpacity={isDark ? '0.46' : '0.32'} />
            </radialGradient>
            <radialGradient id={`radar-spot-${uid}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={isDark ? '#2FD3C5' : '#176C6B'} stopOpacity="0.22" />
              <stop offset="100%" stopColor={isDark ? '#2FD3C5' : '#176C6B'} stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Concentric Heptagons for 1, 2, 3 */}
          {[1, 2, 3].map((level) => (
            <polygon
              key={level}
              points={ringPoints(level)}
              fill={level === 3 ? (isDark ? 'rgba(255,255,255,0.025)' : 'rgba(23,108,107,0.025)') : 'none'}
              stroke={
                level === 2
                  ? isDark
                    ? 'rgba(47, 211, 197, 0.34)'
                    : 'rgba(23, 108, 107, 0.30)'
                  : isDark
                  ? 'rgba(255,255,255,0.12)'
                  : 'rgba(15, 35, 34, 0.10)'
              }
              strokeWidth={level === 2 ? '1.25' : '1'}
              strokeDasharray={level === 2 ? '4 3' : undefined}
            />
          ))}

          {/* Ring scale indicators */}
          {[1, 2, 3].map((level) => (
            <text
              key={`lvl-${level}`}
              x={cx + 5}
              y={cy - (level / 3) * maxR + 4}
              fontSize="9.5"
              fontWeight="600"
              fill={isDark ? 'rgba(204,251,241,0.52)' : '#647877'}
            >
              {level}
            </text>
          ))}

          {/* Axis Spokes + Active Axis Spotlight */}
          {axes.map((a) => {
            const isSelected = a.cfg.code === activeCode;
            return (
              <g key={a.cfg.code}>
                {isSelected && (
                  <line
                    x1={cx}
                    y1={cy}
                    x2={a.xMax}
                    y2={a.yMax}
                    stroke={isDark ? 'rgba(47,211,197,0.32)' : 'rgba(23,108,107,0.22)'}
                    strokeWidth="9"
                    strokeLinecap="round"
                  />
                )}
                <line
                  x1={cx}
                  y1={cy}
                  x2={a.xMax}
                  y2={a.yMax}
                  stroke={
                    isSelected
                      ? isDark
                        ? '#5eead4'
                        : '#176C6B'
                      : isDark
                      ? 'rgba(255,255,255,0.11)'
                      : 'rgba(15,35,34,0.09)'
                  }
                  strokeWidth={isSelected ? '1.6' : '1'}
                />
              </g>
            );
          })}

          {/* Previous Assessment Polygon */}
          {prevPolygon && (
            <polygon
              points={prevPolygon}
              fill={isDark ? 'rgba(229, 138, 99, 0.14)' : 'rgba(196, 99, 63, 0.12)'}
              stroke={isDark ? '#E58A63' : '#C4633F'}
              strokeWidth="1.9"
              strokeDasharray="5 3"
              strokeLinejoin="round"
            />
          )}

          {/* Current Assessment Polygon with Radial Aqua Glow */}
          {items.length > 0 && (
            <polygon
              points={currentPolygon}
              fill={`url(#radar-fill-${uid})`}
              stroke={isDark ? '#2FD3C5' : '#176C6B'}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          )}

          {/* Interactive Vertices & Labels */}
          {axes.map((a) => {
            const isSelected = a.cfg.code === activeCode;
            const dotFill = a.isPain
              ? '#e11d48'
              : a.isAsym
              ? '#f59e0b'
              : isDark
              ? '#2FD3C5'
              : '#176C6B';

            return (
              <g
                key={`node-${a.cfg.code}`}
                className="cursor-pointer"
                onMouseEnter={() => setActiveCode(a.cfg.code)}
                onClick={() => {
                  setActiveCode(a.cfg.code);
                  onSelectAxis?.(a.cfg.code);
                }}
              >
                {/* Generous 20px-radius tap target */}
                <circle cx={a.xCurr} cy={a.yCurr} r="18" fill="transparent" />
                {isSelected && items.length > 0 && (
                  <circle cx={a.xCurr} cy={a.yCurr} r="13" fill={`url(#radar-spot-${uid})`} />
                )}
                {a.isPain && (
                  <>
                    <circle
                      cx={a.xCurr}
                      cy={a.yCurr}
                      r="9.5"
                      fill="none"
                      stroke="#fb7185"
                      strokeWidth="1.5"
                      className="pulse-hotspot"
                    />
                    <circle
                      cx={a.xCurr}
                      cy={a.yCurr}
                      r="11.5"
                      fill="none"
                      stroke="#fb7185"
                      strokeWidth="1"
                      className="pulse-hotspot-secondary"
                    />
                  </>
                )}
                {items.length > 0 && (
                  <circle
                    cx={a.xCurr}
                    cy={a.yCurr}
                    r={isSelected ? '6.2' : '4.5'}
                    fill={dotFill}
                    stroke={isDark ? '#0f2322' : '#fafdfc'}
                    strokeWidth="2"
                  />
                )}

                <text
                  x={a.xLbl}
                  y={a.yLbl}
                  textAnchor={a.textAnchor}
                  fontSize="12"
                  fontWeight={isSelected || a.isPain ? '700' : '600'}
                  fill={
                    a.isPain
                      ? isDark
                        ? '#fda4af'
                        : '#be123c'
                      : isSelected
                      ? isDark
                        ? '#5eead4'
                        : '#176C6B'
                      : isDark
                      ? '#ccfbf1'
                      : '#3a4b4a'
                  }
                >
                  {SHORT_LABELS[a.cfg.code]}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Live Selected Axis Telemetry Bar */}
      {selectedAxis && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs transition-colors duration-200 ${
            isDark
              ? 'border-white/12 bg-white/8 text-teal-50'
              : 'border-[#102626]/8 bg-[#f1f5f4] text-[#0f2322]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold">{selectedAxis.cfg.titleZh}</span>
            {selectedAxis.cfg.bilateral && selectedAxis.curr && (
              <span className={isDark ? 'text-teal-200/80' : 'text-[#647877]'}>
                左 {selectedAxis.curr.left_score ?? '-'} / 右 {selectedAxis.curr.right_score ?? '-'}
              </span>
            )}
            {selectedAxis.isPain && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                  isDark ? 'bg-rose-500/25 text-rose-200' : 'bg-rose-100 text-rose-700'
                }`}
              >
                疼痛/阳性{selectedAxis.curr?.pain_location ? ` · ${selectedAxis.curr.pain_location}` : ''}
              </span>
            )}
            {!selectedAxis.isPain && selectedAxis.isAsym && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                  isDark ? 'bg-amber-400/20 text-amber-200' : 'bg-amber-100 text-amber-800'
                }`}
              >
                左右不对称
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 tabular-nums">
            <span className="font-extrabold">
              {selectedAxis.curr ? `${selectedAxis.currScore} / 3 分` : '未测'}
            </span>
            {selectedAxis.prevScore !== null && selectedAxis.curr && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                  selectedAxis.currScore - selectedAxis.prevScore > 0
                    ? isDark
                      ? 'bg-emerald-400/20 text-emerald-200'
                      : 'bg-emerald-100 text-emerald-700'
                    : selectedAxis.currScore - selectedAxis.prevScore < 0
                    ? isDark
                      ? 'bg-rose-400/20 text-rose-200'
                      : 'bg-rose-100 text-rose-700'
                    : isDark
                    ? 'bg-white/10 text-teal-200'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {selectedAxis.currScore - selectedAxis.prevScore > 0
                  ? `较上次 +${selectedAxis.currScore - selectedAxis.prevScore}`
                  : selectedAxis.currScore - selectedAxis.prevScore === 0
                  ? '较上次 持平'
                  : `较上次 ${selectedAxis.currScore - selectedAxis.prevScore}`}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
