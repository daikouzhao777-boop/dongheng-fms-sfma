import React, { useEffect, useId, useMemo, useState } from 'react';
import { AlertTriangle, MapPin, RotateCw, ShieldCheck } from 'lucide-react';
import { usePhonePreview } from './PhonePreviewShell';
import { assetUrl } from '../lib/assetUrl';

export type BodyZoneId =
  | 'neck'
  | 'left_shoulder'
  | 'right_shoulder'
  | 'thoracic'
  | 'lower_back'
  | 'left_arm'
  | 'right_arm'
  | 'left_hip'
  | 'right_hip'
  | 'left_hamstring'
  | 'right_hamstring'
  | 'left_knee'
  | 'right_knee'
  | 'left_ankle'
  | 'right_ankle';

export interface BodyHotspotItem {
  source: string;
  text: string;
  severity: 'pain' | 'dysfunction' | 'history';
  detail?: string;
}

export interface BodyZoneMeta {
  id: BodyZoneId;
  labelZh: string;
  view: 'front' | 'back';
  cx: number;
  cy: number;
  r: number;
}

/**
 * 解剖方位坐标（0..100 百分比坐标系，与 1:1 正/背面 3D 解剖底图严格像素对齐）：
 * - 正面视图（body_front.jpg）：受测者右侧在画面左侧（x < 50），左侧在画面右侧（x > 50）
 * - 背面视图（body_back.jpg）：受测者左侧在画面左侧（x < 50），右侧在画面右侧（x > 50）
 */
export const BODY_ZONES: BodyZoneMeta[] = [
  { id: 'neck', labelZh: '颈椎 / 颈肩', view: 'back', cx: 50, cy: 26.5, r: 3.4 },
  { id: 'right_shoulder', labelZh: '右肩关节', view: 'front', cx: 41.3, cy: 30.2, r: 3.6 },
  { id: 'left_shoulder', labelZh: '左肩关节', view: 'front', cx: 58.4, cy: 30.4, r: 3.6 },
  { id: 'thoracic', labelZh: '胸椎 / 上背', view: 'back', cx: 50, cy: 35.5, r: 3.6 },
  { id: 'lower_back', labelZh: '下腰 / 腰骶', view: 'back', cx: 50, cy: 46.5, r: 3.6 },
  { id: 'right_arm', labelZh: '右肘 / 腕', view: 'front', cx: 36.7, cy: 41.5, r: 3.4 },
  { id: 'left_arm', labelZh: '左肘 / 腕', view: 'front', cx: 63.1, cy: 41.6, r: 3.4 },
  { id: 'right_hip', labelZh: '右髋 / 腹股沟', view: 'front', cx: 44.2, cy: 54.8, r: 3.6 },
  { id: 'left_hip', labelZh: '左髋 / 腹股沟', view: 'front', cx: 55.3, cy: 54.7, r: 3.6 },
  { id: 'left_hamstring', labelZh: '左大腿后链', view: 'back', cx: 44.2, cy: 63.8, r: 3.4 },
  { id: 'right_hamstring', labelZh: '右大腿后链', view: 'back', cx: 55.6, cy: 63.8, r: 3.4 },
  { id: 'right_knee', labelZh: '右膝关节', view: 'front', cx: 44.6, cy: 72.2, r: 3.6 },
  { id: 'left_knee', labelZh: '左膝关节', view: 'front', cx: 55.3, cy: 72.2, r: 3.6 },
  { id: 'right_ankle', labelZh: '右足踝', view: 'front', cx: 44.0, cy: 89.2, r: 3.4 },
  { id: 'left_ankle', labelZh: '左足踝', view: 'front', cx: 55.6, cy: 89.2, r: 3.4 },
];

const LEGACY_VIEWBOX_COORDS: Record<BodyZoneId, { cx: number; cy: number }> = {
  neck: { cx: 252, cy: 48 },
  right_shoulder: { cx: 61, cy: 76 },
  left_shoulder: { cx: 115, cy: 76 },
  thoracic: { cx: 252, cy: 88 },
  lower_back: { cx: 252, cy: 120 },
  right_arm: { cx: 47, cy: 118 },
  left_arm: { cx: 129, cy: 118 },
  right_hip: { cx: 73, cy: 136 },
  left_hip: { cx: 103, cy: 136 },
  left_hamstring: { cx: 238, cy: 162 },
  right_hamstring: { cx: 266, cy: 162 },
  right_knee: { cx: 74, cy: 189 },
  left_knee: { cx: 102, cy: 189 },
  right_ankle: { cx: 74, cy: 238 },
  left_ankle: { cx: 102, cy: 238 },
};

export const BODY_ZONE_MAP = Object.fromEntries(BODY_ZONES.map((z) => [z.id, z])) as Record<BodyZoneId, BodyZoneMeta>;

function matchZonesForSegment(seg: string, matched: Set<BodyZoneId>) {
  const hasLeft = seg.includes('左');
  const hasRight = seg.includes('右');

  if (/颈|枕下|斜方肌/.test(seg)) matched.add('neck');
  if (/胸椎|胸肋|上背|肩胛/.test(seg)) matched.add('thoracic');
  if (/下背|下腰|腰椎|腰骶|骶髂|腰部|腰痛/.test(seg)) matched.add('lower_back');

  if (/肩|肩袖|盂肱|肩峰|三角肌|胸小肌|背阔肌/.test(seg)) {
    if (hasRight && !hasLeft) matched.add('right_shoulder');
    else if (hasLeft && !hasRight) matched.add('left_shoulder');
    else {
      matched.add('right_shoulder');
      matched.add('left_shoulder');
    }
  }

  if (/肘|腕|前臂|上肢/.test(seg)) {
    if (hasRight && !hasLeft) matched.add('right_arm');
    else if (hasLeft && !hasRight) matched.add('left_arm');
    else {
      matched.add('right_arm');
      matched.add('left_arm');
    }
  }

  if (/髋|腹股沟|髂腰肌|股直肌|骨盆|臀/.test(seg)) {
    if (hasRight && !hasLeft) matched.add('right_hip');
    else if (hasLeft && !hasRight) matched.add('left_hip');
    else {
      matched.add('right_hip');
      matched.add('left_hip');
    }
  }

  if (/腘绳肌|大腿后|后链|膝窝/.test(seg)) {
    if (hasRight && !hasLeft) matched.add('right_hamstring');
    else if (hasLeft && !hasRight) matched.add('left_hamstring');
    else {
      matched.add('right_hamstring');
      matched.add('left_hamstring');
    }
  }

  if (/膝|髌骨/.test(seg)) {
    if (hasRight && !hasLeft) matched.add('right_knee');
    else if (hasLeft && !hasRight) matched.add('left_knee');
    else {
      matched.add('right_knee');
      matched.add('left_knee');
    }
  }

  if (/踝|足|跟腱|小腿|比目鱼|腓肠/.test(seg)) {
    if (hasRight && !hasLeft) matched.add('right_ankle');
    else if (hasLeft && !hasRight) matched.add('left_ankle');
    else {
      matched.add('right_ankle');
      matched.add('left_ankle');
    }
  }
}

export function mapTextToBodyZones(text: string): BodyZoneId[] {
  const t = (text || '').trim();
  if (!t) return [];
  const matched = new Set<BodyZoneId>();
  const segments = t
    .split(/[、，,；;。.\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const seg of segments) {
    matchZonesForSegment(seg, matched);
  }
  return Array.from(matched);
}

export function extractBodyHotspotsFromTexts(
  entries: BodyHotspotItem[]
): Record<BodyZoneId, BodyHotspotItem[]> {
  const result = {} as Record<BodyZoneId, BodyHotspotItem[]>;
  for (const entry of entries) {
    const primaryZones = mapTextToBodyZones(entry.text);
    const zones = primaryZones.length > 0 ? primaryZones : mapTextToBodyZones(entry.detail || '');
    for (const z of zones) {
      if (!result[z]) result[z] = [];
      result[z].push(entry);
    }
  }
  return result;
}

interface Props {
  mode: 'heatmap' | 'picker';
  hotspots?: Record<BodyZoneId, BodyHotspotItem[]>;
  selectedZones?: BodyZoneId[];
  onToggleZone?: (zoneId: BodyZoneId, labelZh: string) => void;
  onSelectZone?: (zoneId: BodyZoneId) => void;
  initialFocusedZone?: BodyZoneId | null;
  compact?: boolean;
  layout?: 'auto' | 'single-flip' | 'dual';
  hideLegend?: boolean;
  hideDetailPanel?: boolean;
}

export const InteractiveBodyMap: React.FC<Props> = ({
  mode,
  hotspots = {} as Record<BodyZoneId, BodyHotspotItem[]>,
  selectedZones = [],
  onToggleZone,
  onSelectZone,
  initialFocusedZone = null,
  compact = false,
  layout = 'auto',
  hideLegend = false,
  hideDetailPanel = false,
}) => {
  const uid = useId();
  const { isMobileUi } = usePhonePreview();
  const activeIds = useMemo(() => Object.keys(hotspots) as BodyZoneId[], [hotspots]);
  const [focusedZone, setFocusedZone] = useState<BodyZoneId | null>(() => initialFocusedZone || activeIds[0] || null);
  const [hoveredZone, setHoveredZone] = useState<BodyZoneId | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const effectiveFocused = useMemo(() => {
    if (focusedZone && hotspots[focusedZone]?.length) return focusedZone;
    return activeIds[0] || null;
  }, [focusedZone, hotspots, activeIds]);

  const useSingleFlip = layout === 'single-flip' || (layout === 'auto' && isMobileUi);

  const [activeView, setActiveView] = useState<'front' | 'back'>(() => {
    const seed = initialFocusedZone || activeIds[0];
    return seed ? BODY_ZONE_MAP[seed]?.view || 'front' : 'front';
  });

  useEffect(() => {
    if (!initialFocusedZone) return;
    setFocusedZone(initialFocusedZone);
    const targetView = BODY_ZONE_MAP[initialFocusedZone]?.view;
    if (targetView) setActiveView(targetView);
  }, [initialFocusedZone]);

  useEffect(() => {
    if (!effectiveFocused) return;
    const targetView = BODY_ZONE_MAP[effectiveFocused]?.view;
    if (targetView) setActiveView(targetView);
  }, [effectiveFocused]);

  const frontHotspotCount = useMemo(
    () => activeIds.filter((id) => BODY_ZONE_MAP[id]?.view === 'front').length,
    [activeIds]
  );
  const backHotspotCount = useMemo(
    () => activeIds.filter((id) => BODY_ZONE_MAP[id]?.view === 'back').length,
    [activeIds]
  );

  const getSeverity = (id: BodyZoneId): 'pain' | 'dysfunction' | 'history' | null => {
    const list = hotspots[id];
    if (!list || list.length === 0) return null;
    if (list.some((i) => i.severity === 'pain')) return 'pain';
    if (list.some((i) => i.severity === 'dysfunction')) return 'dysfunction';
    return 'history';
  };

  const handleZoneActivate = (zone: BodyZoneMeta, sev: ReturnType<typeof getSeverity>) => {
    if (mode === 'picker') {
      onToggleZone?.(zone.id, zone.labelZh);
    } else if (sev) {
      setFocusedZone(zone.id);
      setActiveView(zone.view);
      onSelectZone?.(zone.id);
    }
  };

  const renderPanelHotspots = (view: 'front' | 'back') => {
    const zones = BODY_ZONES.filter((z) => z.view === view);
    return (
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 h-full w-full"
        aria-label={view === 'front' ? '正面解剖交互层' : '背面解剖交互层'}
      >
        <defs>
          <radialGradient id={`heat-pain-${uid}-${view}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e11d48" stopOpacity="0.68" />
            <stop offset="48%" stopColor="#e11d48" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#e11d48" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`heat-warn-${uid}-${view}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#d97706" stopOpacity="0.58" />
            <stop offset="50%" stopColor="#f59e0b" stopOpacity="0.20" />
            <stop offset="100%" stopColor="#d97706" stopOpacity="0" />
          </radialGradient>
        </defs>

        {zones.map((zone) => {
          const sev = getSeverity(zone.id);
          const isPicked = selectedZones.includes(zone.id);
          const isFocused = mode === 'heatmap' ? effectiveFocused === zone.id : isPicked;
          const isHovered = hoveredZone === zone.id;
          const isPainActive = (mode === 'heatmap' && sev === 'pain') || (mode === 'picker' && isPicked);
          const isWarnActive = mode === 'heatmap' && (sev === 'dysfunction' || sev === 'history');
          const interactive = mode === 'picker' || Boolean(sev);

          let dotFill = mode === 'picker' ? 'rgba(23, 108, 107, 0.34)' : 'rgba(23, 108, 107, 0.24)';
          let dotStroke = '#176C6B';
          let dotR = isHovered ? 2.8 : mode === 'picker' ? 2.2 : 1.85;

          if (isPainActive) {
            dotFill = '#e11d48';
            dotStroke = '#fafdfc';
            dotR = isFocused || isHovered ? 3.3 : 2.75;
          } else if (isWarnActive) {
            dotFill = '#d97706';
            dotStroke = '#fafdfc';
            dotR = isFocused || isHovered ? 3.1 : 2.55;
          }

          return (
            <g
              key={zone.id}
              role="button"
              tabIndex={interactive ? 0 : -1}
              aria-label={zone.labelZh}
              className={interactive ? 'cursor-pointer outline-none' : 'outline-none'}
              onMouseEnter={() => {
                if (interactive) setHoveredZone(zone.id);
                if (mode === 'heatmap' && sev) setFocusedZone(zone.id);
              }}
              onMouseLeave={() => setHoveredZone((prev) => (prev === zone.id ? null : prev))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleZoneActivate(zone, sev);
                }
              }}
              onClick={() => handleZoneActivate(zone, sev)}
            >
              <title>{zone.labelZh}</title>

              {/* 双层热力扩散光晕 + 错峰波纹 */}
              {isPainActive && (
                <>
                  <circle cx={zone.cx} cy={zone.cy} r={isFocused ? 13 : 10.5} fill={`url(#heat-pain-${uid}-${view})`} />
                  <circle
                    cx={zone.cx}
                    cy={zone.cy}
                    r={dotR + 2.3}
                    fill="none"
                    stroke="#e11d48"
                    strokeWidth="0.95"
                    className="pulse-hotspot"
                  />
                  <circle
                    cx={zone.cx}
                    cy={zone.cy}
                    r={dotR + 3.4}
                    fill="none"
                    stroke="#fb7185"
                    strokeWidth="0.7"
                    className="pulse-hotspot-secondary"
                  />
                </>
              )}

              {isWarnActive && (
                <>
                  <circle cx={zone.cx} cy={zone.cy} r={isFocused ? 11.5 : 9} fill={`url(#heat-warn-${uid}-${view})`} />
                  {isFocused && (
                    <circle
                      cx={zone.cx}
                      cy={zone.cy}
                      r={dotR + 2.2}
                      fill="none"
                      stroke="#d97706"
                      strokeWidth="0.85"
                      className="pulse-hotspot"
                    />
                  )}
                </>
              )}

              {/* 手机端大点击靶区 */}
              <circle cx={zone.cx} cy={zone.cy} r="7.8" fill="transparent" />

              {/* 中心定位靶点 */}
              <circle
                cx={zone.cx}
                cy={zone.cy}
                r={dotR}
                fill={dotFill}
                stroke={dotStroke}
                strokeWidth={isPainActive || isWarnActive ? '0.95' : '0.65'}
              />
            </g>
          );
        })}
      </svg>
    );
  };

  const renderPanelFace = (view: 'front' | 'back', showFlipPill: boolean) => {
    const isFront = view === 'front';
    const title = isFront ? '正面视图' : '背面视图';
    const img = isFront ? assetUrl('images/body/body_front.jpg') : assetUrl('images/body/body_back.jpg');
    const leftHint = isFront ? '右' : '左';
    const rightHint = isFront ? '左' : '右';
    const otherHotspots = isFront ? backHotspotCount : frontHotspotCount;

    return (
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-[#102626]/10 bg-[#eef3f2]">
        <img
          src={img}
          alt={`解剖${title}`}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover select-none"
          draggable={false}
        />
        {renderPanelHotspots(view)}

        {!showFlipPill ? (
          <span className="pointer-events-none absolute top-2 left-2 rounded-lg border border-[#102626]/10 bg-[#fafdfc]/88 px-2 py-0.5 text-[11px] font-bold text-[#0f2322] backdrop-blur-xs">
            {title}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setActiveView(isFront ? 'back' : 'front')}
            className="pressable absolute top-2 right-2 z-10 inline-flex items-center gap-1 rounded-full border border-[#102626]/12 bg-[#fafdfc]/92 px-2.5 py-1 text-[11px] font-bold text-[#0f2322] shadow-xs backdrop-blur-md hover:bg-white"
          >
            <span>{isFront ? '正面' : '背面'}</span>
            <RotateCw className="h-3 w-3 text-[#176C6B]" />
            {otherHotspots > 0 && (
              <span className="tabular-nums flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-extrabold text-white">
                {otherHotspots}
              </span>
            )}
          </button>
        )}

        <span className="pointer-events-none absolute bottom-1.5 left-2.5 rounded px-1 py-0.5 text-[10px] font-semibold text-[#3a4b4a]/90">
          {leftHint}
        </span>
        <span className="pointer-events-none absolute right-2.5 bottom-1.5 rounded px-1 py-0.5 text-[10px] font-semibold text-[#3a4b4a]/90">
          {rightHint}
        </span>
      </div>
    );
  };

  const renderFallbackSilhouette = (cx: number, label: string, leftHint: string, rightHint: string) => (
    <g>
      <text x={cx} y="16" textAnchor="middle" fontSize="11" fontWeight="700" fill="#3a4b4a">
        {label}
      </text>
      <circle cx={cx} cy="34" r="11" fill="#edf4f3" stroke="#7ca2a0" strokeWidth="1.6" />
      <rect x={cx - 5} y="45" width="10" height="8" rx="3" fill="#edf4f3" />
      <path
        d={`M ${cx - 26} 62 Q ${cx} 54 ${cx + 26} 62 L ${cx + 21} 126 Q ${cx} 133 ${cx - 21} 126 Z`}
        fill="#edf4f3"
        stroke="#7ca2a0"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d={`M ${cx - 26} 64 L ${cx - 40} 118 L ${cx - 44} 148 L ${cx - 35} 148 L ${cx - 30} 118 L ${cx - 22} 78`}
        fill="#edf4f3"
        stroke="#7ca2a0"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d={`M ${cx + 26} 64 L ${cx + 40} 118 L ${cx + 44} 148 L ${cx + 35} 148 L ${cx + 30} 118 L ${cx + 22} 78`}
        fill="#edf4f3"
        stroke="#7ca2a0"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d={`M ${cx - 21} 126 L ${cx - 22} 188 L ${cx - 19} 244 L ${cx - 9} 244 L ${cx - 7} 186 L ${cx} 146 L ${cx + 7} 186 L ${cx + 9} 244 L ${cx + 19} 244 L ${cx + 22} 188 L ${cx + 21} 126`}
        fill="#edf4f3"
        stroke="#7ca2a0"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {label.includes('背面') && (
        <line x1={cx} y1="54" x2={cx} y2="128" stroke="#99b8b6" strokeWidth="1.3" strokeDasharray="3 3" />
      )}
      <text x={cx - 30} y="264" textAnchor="middle" fontSize="10" fontWeight="600" fill="#475569">
        {leftHint}
      </text>
      <text x={cx + 30} y="264" textAnchor="middle" fontSize="10" fontWeight="600" fill="#475569">
        {rightHint}
      </text>
    </g>
  );

  return (
    <div className="space-y-3">
      {/* Header Legend */}
      {!hideLegend && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {mode === 'heatmap' ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-semibold text-rose-700">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
                疼痛 / 阳性预警
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                受限 / 既往主诉
              </span>
            </div>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium text-teal-800">
                <MapPin className="h-3.5 w-3.5" />
                点击 3D 人偶标注疼痛部位
              </span>
              {hoveredZone && (
                <span className="rounded-md bg-[#176C6B]/10 px-2 py-0.5 text-[11px] font-semibold text-[#176C6B]">
                  {BODY_ZONE_MAP[hoveredZone]?.labelZh}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3D Anatomical Front + Back Panels (Single 3D Flip Stage on Mobile, Dual Side-by-Side on Desktop) */}
      {!imgFailed ? (
        useSingleFlip ? (
          <div className="body-flip-scene w-full">
            <div className={`body-flip-card w-full ${activeView === 'back' ? 'is-back' : ''}`}>
              <div className="body-flip-face w-full">{renderPanelFace('front', true)}</div>
              <div className="body-flip-face body-flip-face-back absolute inset-0 w-full">
                {renderPanelFace('back', true)}
              </div>
            </div>
          </div>
        ) : (
          <div className={`grid grid-cols-2 gap-2.5 ${compact ? '' : 'sm:gap-3'}`}>
            {renderPanelFace('front', false)}
            {renderPanelFace('back', false)}
          </div>
        )
      ) : (
        <div className="rounded-xl border border-[#102626]/8 bg-[#f4f8f7] p-2">
          <svg viewBox="0 0 340 276" className={compact ? 'mx-auto h-52 w-full' : 'mx-auto h-64 w-full'}>
            <line x1="170" y1="18" x2="170" y2="258" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="4 4" />
            {renderFallbackSilhouette(88, '正面视图', '右', '左')}
            {renderFallbackSilhouette(252, '背面视图', '左', '右')}

            {BODY_ZONES.map((zone) => {
              const legacy = LEGACY_VIEWBOX_COORDS[zone.id];
              const sev = getSeverity(zone.id);
              const isPicked = selectedZones.includes(zone.id);
              const isFocused = effectiveFocused === zone.id;

              let fill = 'rgba(23, 108, 107, 0.22)';
              let stroke = '#176C6B';
              let r = 4.5;

              if (mode === 'picker') {
                fill = isPicked ? '#e11d48' : 'rgba(23, 108, 107, 0.25)';
                stroke = isPicked ? '#ffffff' : '#176C6B';
                r = isPicked ? 7.5 : 5.5;
              } else if (sev === 'pain') {
                fill = '#e11d48';
                stroke = '#ffffff';
                r = isFocused ? 8.5 : 7;
              } else if (sev === 'dysfunction' || sev === 'history') {
                fill = '#d97706';
                stroke = '#ffffff';
                r = isFocused ? 7.5 : 6.5;
              }

              return (
                <g
                  key={zone.id}
                  role="button"
                  tabIndex={mode === 'picker' || Boolean(sev) ? 0 : -1}
                  aria-label={zone.labelZh}
                  className="cursor-pointer outline-none"
                  onMouseEnter={() => mode === 'heatmap' && sev && setFocusedZone(zone.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleZoneActivate(zone, sev);
                    }
                  }}
                  onClick={() => handleZoneActivate(zone, sev)}
                >
                  <title>{zone.labelZh}</title>
                  <circle cx={legacy.cx} cy={legacy.cy} r="14" fill="transparent" />
                  <circle cx={legacy.cx} cy={legacy.cy} r={r} fill={fill} stroke={stroke} strokeWidth={sev || isPicked ? '2' : '1.2'} />
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* Heatmap Detail Card or Active Zone Chips */}
      {mode === 'heatmap' && !hideDetailPanel && (
        <div className="space-y-2">
          {activeIds.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-800">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
              当前暂无标红痛点或障碍热区，整体关节风险处于安全状态。
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {activeIds.map((id) => {
                  const sev = getSeverity(id);
                  const active = effectiveFocused === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setFocusedZone(id);
                        const v = BODY_ZONE_MAP[id]?.view;
                        if (v) setActiveView(v);
                        onSelectZone?.(id);
                      }}
                      className={`pressable rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                        active
                          ? sev === 'pain'
                            ? 'border-rose-600 bg-rose-600 text-white'
                            : 'border-amber-600 bg-amber-600 text-white'
                          : sev === 'pain'
                          ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                          : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      }`}
                    >
                      {BODY_ZONE_MAP[id]?.labelZh}
                    </button>
                  );
                })}
              </div>

              {effectiveFocused && hotspots[effectiveFocused] && (
                <div className="space-y-1.5 rounded-xl border border-[#102626]/10 bg-[#f1f5f4] p-3 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-[#0f2322]">
                    <AlertTriangle
                      className={`h-3.5 w-3.5 ${
                        getSeverity(effectiveFocused) === 'pain' ? 'text-rose-600' : 'text-amber-600'
                      }`}
                    />
                    {BODY_ZONE_MAP[effectiveFocused]?.labelZh} 风险明细
                  </div>
                  {hotspots[effectiveFocused].map((item, idx) => (
                    <div key={idx} className="rounded-lg bg-[#fafdfc] px-2.5 py-1.5 text-[11px] text-[#3a4b4a] shadow-2xs">
                      <span className="font-bold text-[#176C6B]">[{item.source}] </span>
                      <span>{item.text}</span>
                      {item.detail && <div className="mt-0.5 text-[#647877]">{item.detail}</div>}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {mode === 'picker' && !hideDetailPanel && (
        <div className="flex flex-wrap gap-1.5">
          {BODY_ZONES.map((z) => {
            const picked = selectedZones.includes(z.id);
            return (
              <button
                key={z.id}
                type="button"
                onClick={() => {
                  setActiveView(z.view);
                  onToggleZone?.(z.id, z.labelZh);
                }}
                className={`pressable rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                  picked
                    ? 'border-rose-600 bg-rose-600 text-white'
                    : 'border-[#102626]/10 bg-[#fafdfc] text-[#3a4b4a] hover:border-[#176C6B]/40'
                }`}
              >
                {z.labelZh}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
