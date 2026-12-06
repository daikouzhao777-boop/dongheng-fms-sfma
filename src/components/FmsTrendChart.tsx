import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, TrendingUp } from 'lucide-react';

export interface FmsTrendPoint {
  id: string;
  total_score: number | null;
  asymmetry_count?: number;
  has_pain_flag: boolean;
  assessed_at: string;
}

interface Props {
  history: FmsTrendPoint[];
  compact?: boolean;
  onSelectAssessment?: (id: string) => void;
}

function buildSmoothCurvePath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  if (pts.length === 2) {
    const midX = (pts[0].x + pts[1].x) / 2;
    return `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)} C ${midX.toFixed(1)},${pts[0].y.toFixed(1)} ${midX.toFixed(1)},${pts[1].y.toFixed(1)} ${pts[1].x.toFixed(1)},${pts[1].y.toFixed(1)}`;
  }

  // Catmull-Rom to cubic Bézier for natural Apple-Health organic curve
  let d = `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

export const FmsTrendChart: React.FC<Props> = ({ history, compact = false, onSelectAssessment }) => {
  const uid = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);

  const [activeIdx, setActiveIdx] = useState<number>(() => Math.max(0, history.length - 1));
  const [scrubbing, setScrubbing] = useState(false);
  const [drawReady, setDrawReady] = useState(false);
  const [pathLength, setPathLength] = useState(0);

  useEffect(() => {
    setActiveIdx(Math.max(0, history.length - 1));
  }, [history]);

  const width = compact ? 240 : 520;
  const height = compact ? 124 : 186;
  const padLeft = compact ? 18 : 34;
  const padRight = compact ? 18 : 42;
  const padTop = compact ? 20 : 28;
  const padBottom = compact ? 22 : 28;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const points = useMemo(() => {
    return history.map((item, idx) => {
      const score = Math.min(21, Math.max(0, item.total_score ?? 0));
      const x = history.length === 1 ? width / 2 : padLeft + (idx / (history.length - 1)) * innerW;
      const y = padTop + innerH - (score / 21) * innerH;
      return { x, y, score, ...item };
    });
  }, [history, width, padLeft, innerW, padTop, innerH]);

  const curvePath = useMemo(() => buildSmoothCurvePath(points), [points]);
  const areaPath = useMemo(() => {
    if (points.length < 2) return '';
    const baseY = padTop + innerH;
    return `${curvePath} L ${points[points.length - 1].x.toFixed(1)},${baseY} L ${points[0].x.toFixed(1)},${baseY} Z`;
  }, [curvePath, points, padTop, innerH]);

  useEffect(() => {
    const el = pathRef.current;
    if (!el || points.length < 2) {
      setDrawReady(true);
      return;
    }
    const reduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const len = el.getTotalLength();
    setPathLength(len);
    if (reduced) {
      setDrawReady(true);
      return;
    }
    setDrawReady(false);
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setDrawReady(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [curvePath, points.length]);

  if (history.length === 0) {
    return (
      <div className="flex h-full min-h-[112px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#102626]/12 bg-[#f1f5f4]/70 px-3 py-4 text-center">
        <TrendingUp className="h-4 w-4 text-[#647877]" />
        <p className="mt-1.5 text-[11px] font-medium text-[#647877]">暂无 FMS 历史趋势</p>
      </div>
    );
  }

  const passY = padTop + innerH - (14 / 21) * innerH;
  const safeIdx = Math.min(points.length - 1, Math.max(0, activeIdx));
  const activePoint = points[safeIdx];
  const prevPoint = safeIdx > 0 ? points[safeIdx - 1] : null;
  const stepDelta =
    activePoint && prevPoint && activePoint.total_score !== null && prevPoint.total_score !== null
      ? activePoint.total_score - prevPoint.total_score
      : null;

  const updateScrubIndex = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || points.length <= 1) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / Math.max(1, rect.width)) * width;
    let bestIdx = 0;
    let bestDist = Infinity;
    points.forEach((p, idx) => {
      const dist = Math.abs(p.x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    setActiveIdx(bestIdx);
  };

  return (
    <div className="flex flex-col">
      {/* Live Scrub Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5">
          <span className={`tabular-nums font-extrabold text-[#0f2322] ${compact ? 'text-lg' : 'text-xl'}`}>
            {activePoint?.total_score ?? '--'}
            <span className="ml-0.5 text-[11px] font-semibold text-[#647877]">/21</span>
          </span>
          {stepDelta !== null && (
            <span
              className={`tabular-nums rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                stepDelta > 0
                  ? 'bg-emerald-100 text-emerald-700'
                  : stepDelta < 0
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {stepDelta > 0 ? `+${stepDelta}` : stepDelta === 0 ? '持平' : stepDelta}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="tabular-nums text-[10px] font-medium text-[#647877]">
            {activePoint?.assessed_at.slice(5, 10)}
          </span>
          {!compact && onSelectAssessment && activePoint && (
            <button
              type="button"
              onClick={() => onSelectAssessment(activePoint.id)}
              className="pressable inline-flex items-center gap-0.5 rounded-lg bg-[#176C6B]/10 px-2 py-0.5 text-[11px] font-semibold text-[#176C6B] hover:bg-[#176C6B]/18"
            >
              看报告
              <ArrowUpRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Scrub SVG */}
      <div className="relative mt-1.5 select-none">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          style={{ touchAction: 'pan-y' }}
          className={`w-full cursor-crosshair ${compact ? 'h-[104px]' : 'h-[168px]'}`}
          onPointerDown={(e) => {
            setScrubbing(true);
            updateScrubIndex(e.clientX);
          }}
          onPointerMove={(e) => {
            if (scrubbing || e.pointerType === 'mouse') {
              updateScrubIndex(e.clientX);
            }
          }}
          onPointerUp={() => setScrubbing(false)}
          onPointerCancel={() => setScrubbing(false)}
          onPointerLeave={() => {
            if (scrubbing) setScrubbing(false);
          }}
        >
          <defs>
            <linearGradient id={`area-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#176C6B" stopOpacity="0.28" />
              <stop offset="72%" stopColor="#2FD3C5" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#2FD3C5" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`line-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#176C6B" />
              <stop offset="100%" stopColor="#22a599" />
            </linearGradient>
          </defs>

          {/* Subtle Risk Band Below 14 */}
          <rect
            x={padLeft}
            y={passY}
            width={innerW}
            height={Math.max(0, padTop + innerH - passY)}
            fill="rgba(196, 99, 63, 0.04)"
            rx="4"
          />

          {/* 14-point Injury Threshold Dashed Line */}
          <line
            x1={padLeft}
            y1={passY}
            x2={width - padRight}
            y2={passY}
            stroke="#1f7a5c"
            strokeOpacity="0.45"
            strokeDasharray="3.5 3.5"
            strokeWidth="1.1"
          />
          <text
            x={compact ? padLeft + 2 : width - padRight + 5}
            y={compact ? passY - 4 : passY + 3.5}
            fontSize={compact ? '9' : '10'}
            fontWeight="600"
            fill="#1f7a5c"
            opacity="0.85"
          >
            14{compact ? '' : '分'}
          </text>

          {/* Soft Area Fog */}
          {areaPath && (
            <path
              d={areaPath}
              fill={`url(#area-${uid})`}
              style={{
                opacity: drawReady ? 1 : 0,
                transition: 'opacity 550ms ease 180ms',
              }}
            />
          )}

          {/* Pen-Draw Smooth Curve */}
          {points.length > 1 && (
            <path
              ref={pathRef}
              d={curvePath}
              fill="none"
              stroke={`url(#line-${uid})`}
              strokeWidth={compact ? '2.6' : '3'}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={pathLength || undefined}
              strokeDashoffset={pathLength ? (drawReady ? 0 : pathLength) : undefined}
              style={{
                transition: pathLength
                  ? 'stroke-dashoffset 780ms cubic-bezier(0.22, 1, 0.36, 1)'
                  : undefined,
              }}
            />
          )}

          {/* Magnetic Crosshair Guide Line */}
          {activePoint && (
            <line
              x1={activePoint.x}
              y1={padTop - 4}
              x2={activePoint.x}
              y2={padTop + innerH + 2}
              stroke={activePoint.has_pain_flag ? '#e11d48' : '#176C6B'}
              strokeOpacity="0.32"
              strokeWidth="1.2"
              strokeDasharray="2.5 2.5"
            />
          )}

          {/* Data Nodes */}
          {points.map((p, idx) => {
            const isActive = idx === safeIdx;
            const nodeColor = p.has_pain_flag ? '#e11d48' : '#176C6B';
            return (
              <g
                key={p.id}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIdx(idx);
                  if (idx === safeIdx && onSelectAssessment) {
                    onSelectAssessment(p.id);
                  }
                }}
              >
                {isActive && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={compact ? 8 : 10}
                    fill={p.has_pain_flag ? 'rgba(225,29,72,0.18)' : 'rgba(47,211,197,0.28)'}
                  />
                )}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isActive ? (compact ? 4.4 : 5.5) : compact ? 2.6 : 3.5}
                  fill={isActive ? '#fafdfc' : nodeColor}
                  stroke={nodeColor}
                  strokeWidth={isActive ? (compact ? 2.4 : 2.8) : 1.5}
                />
                {!compact && (
                  <text
                    x={p.x}
                    y={height - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight={isActive ? '700' : '500'}
                    fill={isActive ? '#0f2322' : '#647877'}
                  >
                    {p.assessed_at.slice(5, 10)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Subtle Interactive Hint */}
      <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#647877]">
        <span>{points.length > 1 ? '左右划动搓擦看历次' : '单次评估基准'}</span>
        {activePoint?.has_pain_flag && (
          <span className="font-semibold text-rose-600">含疼痛标记</span>
        )}
      </div>
    </div>
  );
};
