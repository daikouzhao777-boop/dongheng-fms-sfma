export interface NormalizedPoint {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export type PosePresetId =
  | 'GENERAL'
  | 'DEEP_SQUAT'
  | 'HURDLE_STEP'
  | 'INLINE_LUNGE'
  | 'SHOULDER_MOBILITY'
  | 'ASLR'
  | 'TRUNK_STABILITY_PUSHUP'
  | 'ROTARY_STABILITY'
  | 'OVERHEAD_DEEP_SQUAT'
  | 'SINGLE_LEG_STANCE'
  | 'MS_FLEXION'
  | 'MS_EXTENSION';

export type PoseMetricStatus = 'good' | 'attention' | 'unavailable';

export interface PoseAngleArcSpec {
  a: number;
  b: number;
  c: number;
  label: string;
  angleDeg: number;
  status: PoseMetricStatus;
}

export interface PoseReferenceLineSpec {
  from: { x: number; y: number };
  to: { x: number; y: number };
  label: string;
  style: 'horizontal' | 'vertical' | 'alignment';
}

export interface PoseMetricResult {
  id: string;
  label: string;
  valueDeg: number | null;
  displayValue: string;
  referenceText: string;
  status: PoseMetricStatus;
  statusLabel: string;
  note: string;
}

export interface PosePresetConfig {
  id: PosePresetId;
  titleZh: string;
  category: 'GENERAL' | 'FMS' | 'SFMA';
  cameraHint: string;
  description: string;
}

export interface PoseAnalysisReport {
  presetId: PosePresetId;
  presetTitle: string;
  cameraHint: string;
  detected: boolean;
  visibleCount: number;
  avgVisibility: number;
  metrics: PoseMetricResult[];
  angleArcs: PoseAngleArcSpec[];
  referenceLines: PoseReferenceLineSpec[];
  summaryText: string;
  disclaimer: string;
}

export const POSE_VISIBILITY_THRESHOLD = 0.45;

export const POSE_DISCLAIMER_ZH = 'AI 辅助测量参考，不替代临床评分与疼痛判断';

const LM = {
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

const CORE_INDICES = [
  0,
  LM.LEFT_SHOULDER,
  LM.RIGHT_SHOULDER,
  LM.LEFT_ELBOW,
  LM.RIGHT_ELBOW,
  LM.LEFT_WRIST,
  LM.RIGHT_WRIST,
  LM.LEFT_HIP,
  LM.RIGHT_HIP,
  LM.LEFT_KNEE,
  LM.RIGHT_KNEE,
  LM.LEFT_ANKLE,
  LM.RIGHT_ANKLE,
];

export const POSE_PRESETS: PosePresetConfig[] = [
  {
    id: 'GENERAL',
    titleZh: '通用体态与对称性',
    category: 'GENERAL',
    cameraHint: '建议正面或侧面全身入镜，保持自然站姿',
    description: '测量双肩水平度、骨盆水平度及左右膝关节角度对称性。',
  },
  {
    id: 'DEEP_SQUAT',
    titleZh: '深蹲（过顶深蹲）',
    category: 'FMS',
    cameraHint: '建议正面或侧面全身入镜，定帧下蹲最低点',
    description: '辅助测量双膝屈曲角、髋屈曲角与躯干前倾角度。',
  },
  {
    id: 'HURDLE_STEP',
    titleZh: '跨栏步',
    category: 'FMS',
    cameraHint: '建议正面全身入镜，完整展示骨盆与支撑腿',
    description: '辅助测量骨盆水平倾角、肩线倾角与双侧髋关节活动角。',
  },
  {
    id: 'INLINE_LUNGE',
    titleZh: '直线弓箭步',
    category: 'FMS',
    cameraHint: '建议侧面全身入镜，定帧后膝触板瞬间',
    description: '辅助测量前后腿膝关节屈曲角与躯干垂直偏角。',
  },
  {
    id: 'SHOULDER_MOBILITY',
    titleZh: '肩部灵活性',
    category: 'FMS',
    cameraHint: '建议背面或正面半身入镜，完整包含头顶与双肘腕',
    description: '辅助测量双肘屈曲角、肩线水平倾角与上臂外展角度。',
  },
  {
    id: 'ASLR',
    titleZh: '主动直腿上抬',
    category: 'FMS',
    cameraHint: '建议侧面仰卧全身入镜，双脚保持在画面内',
    description: '辅助测量双膝伸直保持度与主动抬腿髋关节角度。',
  },
  {
    id: 'TRUNK_STABILITY_PUSHUP',
    titleZh: '躯干稳定俯卧撑',
    category: 'FMS',
    cameraHint: '建议侧面全身入镜，定帧推起稳定瞬间',
    description: '辅助测量肩-髋-踝身体对齐直线角与肘关节伸展角度。',
  },
  {
    id: 'ROTARY_STABILITY',
    titleZh: '旋转稳定性',
    category: 'FMS',
    cameraHint: '建议侧面或斜侧面入镜，完整展示肩髋与四肢支撑',
    description: '辅助测量骨盆水平倾角与双侧髋关节对位角度。',
  },
  {
    id: 'OVERHEAD_DEEP_SQUAT',
    titleZh: '过顶深蹲（SFMA）',
    category: 'SFMA',
    cameraHint: '建议正面或侧面全身入镜，完整保留过顶双手与足踝',
    description: '辅助测量过顶上举肩角、双膝屈曲角与躯干前倾角度。',
  },
  {
    id: 'SINGLE_LEG_STANCE',
    titleZh: '单腿站立',
    category: 'SFMA',
    cameraHint: '建议正面全身入镜，观察骨盆水平与单腿支撑力线',
    description: '辅助测量骨盆水平倾角、肩线倾角与支撑/抬腿侧髋角。',
  },
  {
    id: 'MS_FLEXION',
    titleZh: '多节段屈曲',
    category: 'SFMA',
    cameraHint: '建议侧面全身入镜，定帧弯腰触脚尖最低点',
    description: '辅助测量双膝伸直保持度与髋关节前屈折叠角度。',
  },
  {
    id: 'MS_EXTENSION',
    titleZh: '多节段伸展',
    category: 'SFMA',
    cameraHint: '建议侧面全身入镜，展示手臂贴耳高举与全身后仰',
    description: '辅助测量双肩上举角与肩-髋-踝整体后伸对齐角度。',
  },
];

export const POSE_PRESET_MAP = Object.fromEntries(
  POSE_PRESETS.map((preset) => [preset.id, preset])
) as Record<PosePresetId, PosePresetConfig>;

const MOVEMENT_TO_PRESET: Record<string, PosePresetId> = {
  GENERAL: 'GENERAL',
  DEEP_SQUAT: 'DEEP_SQUAT',
  HURDLE_STEP: 'HURDLE_STEP',
  INLINE_LUNGE: 'INLINE_LUNGE',
  SHOULDER_MOBILITY: 'SHOULDER_MOBILITY',
  ASLR: 'ASLR',
  TRUNK_STABILITY_PUSHUP: 'TRUNK_STABILITY_PUSHUP',
  ROTARY_STABILITY: 'ROTARY_STABILITY',
  OVERHEAD_DEEP_SQUAT: 'OVERHEAD_DEEP_SQUAT',
  SINGLE_LEG_STANCE: 'SINGLE_LEG_STANCE',
  MS_FLEXION: 'MS_FLEXION',
  MS_EXTENSION: 'MS_EXTENSION',
  UE_PATTERN_1: 'SHOULDER_MOBILITY',
  UE_PATTERN_2: 'SHOULDER_MOBILITY',
};

export function resolvePresetIdForMovement(movementCode?: string): PosePresetId {
  if (!movementCode) {
    return 'GENERAL';
  }
  const normalized = movementCode.trim().toUpperCase();
  return MOVEMENT_TO_PRESET[normalized] ?? 'GENERAL';
}

function normalizeAspect(aspect?: number): number {
  if (typeof aspect !== 'number' || !Number.isFinite(aspect) || aspect <= 0) {
    return 1;
  }
  return aspect;
}

function isFinitePoint(pt?: NormalizedPoint | null): pt is NormalizedPoint {
  return pt != null && Number.isFinite(pt.x) && Number.isFinite(pt.y);
}

function normalizeVisibility(vis?: number): number {
  if (vis === undefined) return 1;
  return Number.isFinite(vis) ? Math.max(0, Math.min(1, vis)) : 0;
}

function isPointVisible(pt?: NormalizedPoint | null): pt is NormalizedPoint {
  return isFinitePoint(pt) && normalizeVisibility(pt.visibility) >= POSE_VISIBILITY_THRESHOLD;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function formatDeg(value: number): string {
  const rounded = roundOneDecimal(value);
  return Number.isInteger(rounded) ? `${rounded}°` : `${rounded.toFixed(1)}°`;
}

function getStatusLabel(status: PoseMetricStatus): string {
  if (status === 'good') return '参考正常';
  if (status === 'attention') return '建议关注';
  return '关节不可见';
}

export function computeAngle2D(
  a: NormalizedPoint,
  b: NormalizedPoint,
  c: NormalizedPoint,
  aspect = 1
): number | null {
  if (!isFinitePoint(a) || !isFinitePoint(b) || !isFinitePoint(c)) {
    return null;
  }
  const s = normalizeAspect(aspect);
  const ax = (a.x - b.x) * s;
  const ay = a.y - b.y;
  const cx = (c.x - b.x) * s;
  const cy = c.y - b.y;
  const normA = Math.hypot(ax, ay);
  const normC = Math.hypot(cx, cy);
  if (normA < 1e-6 || normC < 1e-6) {
    return null;
  }
  const cosTheta = Math.max(-1, Math.min(1, (ax * cx + ay * cy) / (normA * normC)));
  const deg = (Math.acos(cosTheta) * 180) / Math.PI;
  return Number.isFinite(deg) ? deg : null;
}

function computeAngle3D(
  a?: NormalizedPoint | null,
  b?: NormalizedPoint | null,
  c?: NormalizedPoint | null
): number | null {
  if (!isFinitePoint(a) || !isFinitePoint(b) || !isFinitePoint(c)) {
    return null;
  }
  if (!Number.isFinite(a.z) || !Number.isFinite(b.z) || !Number.isFinite(c.z)) {
    return null;
  }
  const ax = a.x - b.x;
  const ay = a.y - b.y;
  const az = a.z - b.z;
  const cx = c.x - b.x;
  const cy = c.y - b.y;
  const cz = c.z - b.z;
  const normA = Math.hypot(ax, ay, az);
  const normC = Math.hypot(cx, cy, cz);
  if (normA < 1e-6 || normC < 1e-6) {
    return null;
  }
  const cosTheta = Math.max(-1, Math.min(1, (ax * cx + ay * cy + az * cz) / (normA * normC)));
  const deg = (Math.acos(cosTheta) * 180) / Math.PI;
  return Number.isFinite(deg) ? deg : null;
}

export function computeLineTiltDeg(
  a: NormalizedPoint,
  b: NormalizedPoint,
  aspect = 1
): number | null {
  if (!isFinitePoint(a) || !isFinitePoint(b)) {
    return null;
  }
  const s = normalizeAspect(aspect);
  const dx = (b.x - a.x) * s;
  const dy = b.y - a.y;
  if (Math.hypot(dx, dy) < 1e-6) {
    return null;
  }
  const rad = Math.atan2(Math.abs(dy), Math.abs(dx));
  const deg = (rad * 180) / Math.PI;
  return Number.isFinite(deg) ? deg : null;
}

function computeVerticalTiltDeg(
  top: NormalizedPoint,
  bottom: NormalizedPoint,
  aspect = 1
): number | null {
  if (!isFinitePoint(top) || !isFinitePoint(bottom)) {
    return null;
  }
  const s = normalizeAspect(aspect);
  const dx = (bottom.x - top.x) * s;
  const dy = bottom.y - top.y;
  if (Math.hypot(dx, dy) < 1e-6) {
    return null;
  }
  const rad = Math.atan2(Math.abs(dx), Math.abs(dy));
  const deg = (rad * 180) / Math.PI;
  return Number.isFinite(deg) ? deg : null;
}

function midpoint(a: NormalizedPoint, b: NormalizedPoint): NormalizedPoint {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
    visibility: Math.min(normalizeVisibility(a.visibility), normalizeVisibility(b.visibility)),
  };
}

interface MetricBuildContext {
  landmarks: NormalizedPoint[];
  worldLandmarks: NormalizedPoint[] | null;
  aspect: number;
  metrics: PoseMetricResult[];
  angleArcs: PoseAngleArcSpec[];
  referenceLines: PoseReferenceLineSpec[];
}

interface JointAngleRule {
  id: string;
  label: string;
  arcLabel: string;
  a: number;
  b: number;
  c: number;
  referenceText: string;
  minGood: number;
  maxGood: number;
  goodNote: string;
  attentionNote: string;
}

function evaluateJointAngle(ctx: MetricBuildContext, rule: JointAngleRule): number | null {
  const pa = ctx.landmarks[rule.a];
  const pb = ctx.landmarks[rule.b];
  const pc = ctx.landmarks[rule.c];

  if (!isPointVisible(pa) || !isPointVisible(pb) || !isPointVisible(pc)) {
    ctx.metrics.push({
      id: rule.id,
      label: rule.label,
      valueDeg: null,
      displayValue: '未检出',
      referenceText: rule.referenceText,
      status: 'unavailable',
      statusLabel: getStatusLabel('unavailable'),
      note: '对应关节点置信度不足或被遮挡，暂不输出数值。',
    });
    return null;
  }

  const rawDeg = computeAngle2D(pa, pb, pc, ctx.aspect);
  if (rawDeg === null) {
    ctx.metrics.push({
      id: rule.id,
      label: rule.label,
      valueDeg: null,
      displayValue: '未检出',
      referenceText: rule.referenceText,
      status: 'unavailable',
      statusLabel: getStatusLabel('unavailable'),
      note: '关键点位置重叠，无法构成有效角度。',
    });
    return null;
  }

  const valueDeg = roundOneDecimal(rawDeg);
  const inRange = valueDeg >= rule.minGood && valueDeg <= rule.maxGood;
  const status: PoseMetricStatus = inRange ? 'good' : 'attention';

  let note = inRange ? rule.goodNote : rule.attentionNote;
  if (ctx.worldLandmarks && ctx.worldLandmarks.length >= 33) {
    const wa = ctx.worldLandmarks[rule.a];
    const wb = ctx.worldLandmarks[rule.b];
    const wc = ctx.worldLandmarks[rule.c];
    if (isPointVisible(wa) && isPointVisible(wb) && isPointVisible(wc)) {
      const deg3d = computeAngle3D(wa, wb, wc);
      if (deg3d !== null) {
        note = `${note}（3D 空间参考 ${formatDeg(deg3d)}）`;
      }
    }
  }

  ctx.metrics.push({
    id: rule.id,
    label: rule.label,
    valueDeg,
    displayValue: formatDeg(valueDeg),
    referenceText: rule.referenceText,
    status,
    statusLabel: getStatusLabel(status),
    note,
  });

  ctx.angleArcs.push({
    a: rule.a,
    b: rule.b,
    c: rule.c,
    label: rule.arcLabel,
    angleDeg: valueDeg,
    status,
  });

  return valueDeg;
}

function evaluateHorizontalTilt(
  ctx: MetricBuildContext,
  id: string,
  label: string,
  idxA: number,
  idxB: number,
  maxGoodDeg: number,
  referenceText: string,
  lineLabel: string
): void {
  const pa = ctx.landmarks[idxA];
  const pb = ctx.landmarks[idxB];

  if (!isPointVisible(pa) || !isPointVisible(pb)) {
    ctx.metrics.push({
      id,
      label,
      valueDeg: null,
      displayValue: '未检出',
      referenceText,
      status: 'unavailable',
      statusLabel: getStatusLabel('unavailable'),
      note: '左右关键点未同时稳定检出，暂不评估水平倾角。',
    });
    return;
  }

  const rawTilt = computeLineTiltDeg(pa, pb, ctx.aspect);
  if (rawTilt === null) {
    ctx.metrics.push({
      id,
      label,
      valueDeg: null,
      displayValue: '未检出',
      referenceText,
      status: 'unavailable',
      statusLabel: getStatusLabel('unavailable'),
      note: '左右关键点间距过小，无法计算水平倾角。',
    });
    return;
  }

  const valueDeg = roundOneDecimal(rawTilt);
  const status: PoseMetricStatus = valueDeg <= maxGoodDeg ? 'good' : 'attention';

  ctx.metrics.push({
    id,
    label,
    valueDeg,
    displayValue: formatDeg(valueDeg),
    referenceText,
    status,
    statusLabel: getStatusLabel(status),
    note: status === 'good' ? '左右对称保持较为平稳。' : `偏离水平 ${formatDeg(valueDeg)}，建议观察是否存在高低侧代偿。`,
  });

  ctx.referenceLines.push({
    from: { x: pa.x, y: pa.y },
    to: { x: pb.x, y: pb.y },
    label: lineLabel,
    style: 'horizontal',
  });
}

function evaluateTrunkLean(
  ctx: MetricBuildContext,
  maxGoodDeg: number,
  referenceText: string
): void {
  const ls = ctx.landmarks[LM.LEFT_SHOULDER];
  const rs = ctx.landmarks[LM.RIGHT_SHOULDER];
  const lh = ctx.landmarks[LM.LEFT_HIP];
  const rh = ctx.landmarks[LM.RIGHT_HIP];

  if (!isPointVisible(ls) || !isPointVisible(rs) || !isPointVisible(lh) || !isPointVisible(rh)) {
    ctx.metrics.push({
      id: 'trunk_lean',
      label: '躯干前倾/偏斜角',
      valueDeg: null,
      displayValue: '未检出',
      referenceText,
      status: 'unavailable',
      statusLabel: getStatusLabel('unavailable'),
      note: '肩部或骨盆关键点遮挡，无法计算躯干轴线倾角。',
    });
    return;
  }

  const shoulderMid = midpoint(ls, rs);
  const hipMid = midpoint(lh, rh);
  const rawLean = computeVerticalTiltDeg(shoulderMid, hipMid, ctx.aspect);
  if (rawLean === null) {
    ctx.metrics.push({
      id: 'trunk_lean',
      label: '躯干前倾/偏斜角',
      valueDeg: null,
      displayValue: '未检出',
      referenceText,
      status: 'unavailable',
      statusLabel: getStatusLabel('unavailable'),
      note: '躯干投影长度过短，暂不计算前倾角度。',
    });
    return;
  }

  const valueDeg = roundOneDecimal(rawLean);
  const status: PoseMetricStatus = valueDeg <= maxGoodDeg ? 'good' : 'attention';

  ctx.metrics.push({
    id: 'trunk_lean',
    label: '躯干前倾/偏斜角',
    valueDeg,
    displayValue: formatDeg(valueDeg),
    referenceText,
    status,
    statusLabel: getStatusLabel(status),
    note: status === 'good' ? '躯干中轴接近垂直稳定状态。' : `躯干偏离垂直线 ${formatDeg(valueDeg)}，提示可关注核心或踝髋受限代偿。`,
  });

  ctx.referenceLines.push({
    from: { x: shoulderMid.x, y: shoulderMid.y },
    to: { x: hipMid.x, y: hipMid.y },
    label: '躯干轴线',
    style: 'vertical',
  });
}

function addAsymmetryCheck(
  ctx: MetricBuildContext,
  leftId: string,
  rightId: string,
  pairLabel: string,
  thresholdDeg = 15
): void {
  const leftMetric = ctx.metrics.find((m) => m.id === leftId);
  const rightMetric = ctx.metrics.find((m) => m.id === rightId);
  if (!leftMetric || !rightMetric || leftMetric.valueDeg === null || rightMetric.valueDeg === null) {
    return;
  }
  const diff = roundOneDecimal(Math.abs(leftMetric.valueDeg - rightMetric.valueDeg));
  if (diff <= thresholdDeg) {
    return;
  }
  const asymNote = `左右${pairLabel}差值 ${formatDeg(diff)}（>${thresholdDeg}°），提示双侧明显不对称。`;
  for (const m of [leftMetric, rightMetric]) {
    m.status = 'attention';
    m.statusLabel = getStatusLabel('attention');
    m.note = asymNote;
  }
  for (const arc of ctx.angleArcs) {
    if ((arc.label.includes('左') || arc.label.includes('右')) && arc.label.includes(pairLabel)) {
      arc.status = 'attention';
    }
  }
}

function addAlignmentLine(ctx: MetricBuildContext, idxA: number, idxB: number, label: string): void {
  const pa = ctx.landmarks[idxA];
  const pb = ctx.landmarks[idxB];
  if (isPointVisible(pa) && isPointVisible(pb)) {
    ctx.referenceLines.push({
      from: { x: pa.x, y: pa.y },
      to: { x: pb.x, y: pb.y },
      label,
      style: 'alignment',
    });
  }
}

function buildPresetMetrics(ctx: MetricBuildContext, presetId: PosePresetId): void {
  const leftKneeRule = (minGood: number, maxGood: number, referenceText: string): JointAngleRule => ({
    id: 'left_knee',
    label: '左膝关节角',
    arcLabel: '左膝',
    a: LM.LEFT_HIP,
    b: LM.LEFT_KNEE,
    c: LM.LEFT_ANKLE,
    referenceText,
    minGood,
    maxGood,
    goodNote: '左膝角度处于参考区间内。',
    attentionNote: '左膝角度超出当前动作常规参考范围，建议结合侧面/正面复核。',
  });

  const rightKneeRule = (minGood: number, maxGood: number, referenceText: string): JointAngleRule => ({
    id: 'right_knee',
    label: '右膝关节角',
    arcLabel: '右膝',
    a: LM.RIGHT_HIP,
    b: LM.RIGHT_KNEE,
    c: LM.RIGHT_ANKLE,
    referenceText,
    minGood,
    maxGood,
    goodNote: '右膝角度处于参考区间内。',
    attentionNote: '右膝角度超出当前动作常规参考范围，建议结合侧面/正面复核。',
  });

  const leftHipRule = (minGood: number, maxGood: number, referenceText: string): JointAngleRule => ({
    id: 'left_hip',
    label: '左髋关节角',
    arcLabel: '左髋',
    a: LM.LEFT_SHOULDER,
    b: LM.LEFT_HIP,
    c: LM.LEFT_KNEE,
    referenceText,
    minGood,
    maxGood,
    goodNote: '左髋折叠/伸展幅度处于参考区间。',
    attentionNote: '左髋角度偏离参考范围，建议关注髋灵活性或躯干代偿。',
  });

  const rightHipRule = (minGood: number, maxGood: number, referenceText: string): JointAngleRule => ({
    id: 'right_hip',
    label: '右髋关节角',
    arcLabel: '右髋',
    a: LM.RIGHT_SHOULDER,
    b: LM.RIGHT_HIP,
    c: LM.RIGHT_KNEE,
    referenceText,
    minGood,
    maxGood,
    goodNote: '右髋折叠/伸展幅度处于参考区间。',
    attentionNote: '右髋角度偏离参考范围，建议关注髋灵活性或躯干代偿。',
  });

  switch (presetId) {
    case 'GENERAL': {
      evaluateHorizontalTilt(ctx, 'shoulder_tilt', '双肩水平倾角', LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, 5, '≤ 5° 为平稳', '双肩参考线');
      evaluateHorizontalTilt(ctx, 'pelvis_tilt', '骨盆水平倾角', LM.LEFT_HIP, LM.RIGHT_HIP, 5, '≤ 5° 为平稳', '骨盆参考线');
      evaluateJointAngle(ctx, leftKneeRule(160, 180, '自然站立 160°–180°'));
      evaluateJointAngle(ctx, rightKneeRule(160, 180, '自然站立 160°–180°'));
      addAsymmetryCheck(ctx, 'left_knee', 'right_knee', '膝', 15);
      break;
    }
    case 'DEEP_SQUAT': {
      evaluateJointAngle(ctx, leftKneeRule(55, 135, '下蹲深度参考 55°–135°'));
      evaluateJointAngle(ctx, rightKneeRule(55, 135, '下蹲深度参考 55°–135°'));
      evaluateJointAngle(ctx, leftHipRule(45, 125, '髋折叠参考 45°–125°'));
      evaluateTrunkLean(ctx, 35, '躯干前倾 ≤ 35°');
      addAsymmetryCheck(ctx, 'left_knee', 'right_knee', '膝', 15);
      break;
    }
    case 'HURDLE_STEP': {
      evaluateHorizontalTilt(ctx, 'pelvis_tilt', '骨盆水平倾角', LM.LEFT_HIP, LM.RIGHT_HIP, 6, '≤ 6°（骨盆稳定）', '骨盆水平线');
      evaluateHorizontalTilt(ctx, 'shoulder_tilt', '双肩水平倾角', LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, 6, '≤ 6°（测试杆平稳）', '肩线参考');
      evaluateJointAngle(ctx, leftHipRule(60, 180, '跨步/支撑髋角 60°–180°'));
      evaluateJointAngle(ctx, rightHipRule(60, 180, '跨步/支撑髋角 60°–180°'));
      break;
    }
    case 'INLINE_LUNGE': {
      evaluateJointAngle(ctx, leftKneeRule(75, 125, '下蹲触板参考 75°–125°'));
      evaluateJointAngle(ctx, rightKneeRule(75, 125, '后膝下沉参考 75°–125°'));
      evaluateTrunkLean(ctx, 15, '躯干偏斜 ≤ 15°');
      break;
    }
    case 'SHOULDER_MOBILITY': {
      evaluateJointAngle(ctx, {
        id: 'left_elbow',
        label: '左肘屈曲角',
        arcLabel: '左肘',
        a: LM.LEFT_SHOULDER,
        b: LM.LEFT_ELBOW,
        c: LM.LEFT_WRIST,
        referenceText: '摸背屈肘参考 25°–140°',
        minGood: 25,
        maxGood: 140,
        goodNote: '左肘屈曲完成摸背动作。',
        attentionNote: '左肘屈曲偏小或受限，可结合双拳距离评估。',
      });
      evaluateJointAngle(ctx, {
        id: 'right_elbow',
        label: '右肘屈曲角',
        arcLabel: '右肘',
        a: LM.RIGHT_SHOULDER,
        b: LM.RIGHT_ELBOW,
        c: LM.RIGHT_WRIST,
        referenceText: '摸背屈肘参考 25°–140°',
        minGood: 25,
        maxGood: 140,
        goodNote: '右肘屈曲完成摸背动作。',
        attentionNote: '右肘屈曲偏小或受限，可结合双拳距离评估。',
      });
      evaluateHorizontalTilt(ctx, 'shoulder_tilt', '双肩水平倾角', LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, 8, '≤ 8°（避免耸肩代偿）', '双肩水平线');
      break;
    }
    case 'ASLR': {
      evaluateJointAngle(ctx, leftKneeRule(165, 180, '≥ 165°（保持直膝）'));
      evaluateJointAngle(ctx, rightKneeRule(165, 180, '≥ 165°（固定腿伸直）'));
      evaluateJointAngle(ctx, leftHipRule(70, 180, '抬腿达标髋角参考'));
      evaluateJointAngle(ctx, rightHipRule(70, 180, '对侧髋伸展参考'));
      break;
    }
    case 'TRUNK_STABILITY_PUSHUP': {
      evaluateJointAngle(ctx, {
        id: 'left_body_align',
        label: '左侧肩-髋-踝直线角',
        arcLabel: '左体线',
        a: LM.LEFT_SHOULDER,
        b: LM.LEFT_HIP,
        c: LM.LEFT_ANKLE,
        referenceText: '165°–180°（核心成一线）',
        minGood: 165,
        maxGood: 180,
        goodNote: '左侧躯干抗伸展对位良好。',
        attentionNote: '左侧肩-髋-踝未成直线，可能存在塌腰或抬臀代偿。',
      });
      evaluateJointAngle(ctx, {
        id: 'right_body_align',
        label: '右侧肩-髋-踝直线角',
        arcLabel: '右体线',
        a: LM.RIGHT_SHOULDER,
        b: LM.RIGHT_HIP,
        c: LM.RIGHT_ANKLE,
        referenceText: '165°–180°（核心成一线）',
        minGood: 165,
        maxGood: 180,
        goodNote: '右侧躯干抗伸展对位良好。',
        attentionNote: '右侧肩-髋-踝未成直线，可能存在塌腰或抬臀代偿。',
      });
      evaluateJointAngle(ctx, {
        id: 'left_elbow',
        label: '左肘伸展角',
        arcLabel: '左肘',
        a: LM.LEFT_SHOULDER,
        b: LM.LEFT_ELBOW,
        c: LM.LEFT_WRIST,
        referenceText: '≥ 150°（推起撑直）',
        minGood: 150,
        maxGood: 180,
        goodNote: '上肢支撑伸展充分。',
        attentionNote: '肘关节尚未完全撑起或处于蓄力屈肘位。',
      });
      addAlignmentLine(ctx, LM.LEFT_SHOULDER, LM.LEFT_ANKLE, '身体直线对齐');
      break;
    }
    case 'ROTARY_STABILITY': {
      evaluateHorizontalTilt(ctx, 'pelvis_tilt', '骨盆水平倾角', LM.LEFT_HIP, LM.RIGHT_HIP, 8, '≤ 8°（骨盆抗旋转）', '骨盆参考线');
      evaluateJointAngle(ctx, leftHipRule(75, 180, '支撑/伸展髋角参考'));
      evaluateJointAngle(ctx, rightHipRule(75, 180, '支撑/伸展髋角参考'));
      break;
    }
    case 'OVERHEAD_DEEP_SQUAT': {
      evaluateJointAngle(ctx, {
        id: 'left_shoulder_overhead',
        label: '左肩过顶上举角',
        arcLabel: '左肩举',
        a: LM.LEFT_HIP,
        b: LM.LEFT_SHOULDER,
        c: LM.LEFT_WRIST,
        referenceText: '≥ 150°（双臂高举过顶）',
        minGood: 150,
        maxGood: 180,
        goodNote: '左臂过顶高举位置良好。',
        attentionNote: '左臂尚未完全举至过顶参考线，注意背阔肌/胸椎受限。',
      });
      evaluateJointAngle(ctx, leftKneeRule(55, 135, '深蹲最低点参考 55°–135°'));
      evaluateJointAngle(ctx, rightKneeRule(55, 135, '深蹲最低点参考 55°–135°'));
      evaluateTrunkLean(ctx, 35, '躯干前倾 ≤ 35°');
      addAsymmetryCheck(ctx, 'left_knee', 'right_knee', '膝', 15);
      break;
    }
    case 'SINGLE_LEG_STANCE': {
      evaluateHorizontalTilt(ctx, 'pelvis_tilt', '骨盆水平倾角', LM.LEFT_HIP, LM.RIGHT_HIP, 5, '≤ 5°（无骨盆侧倾）', '骨盆水平线');
      evaluateHorizontalTilt(ctx, 'shoulder_tilt', '双肩水平倾角', LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, 5, '≤ 5°（无躯干代偿）', '肩线参考');
      evaluateJointAngle(ctx, leftHipRule(75, 180, '抬腿约 90° / 支撑约 180°'));
      evaluateJointAngle(ctx, rightHipRule(75, 180, '抬腿约 90° / 支撑约 180°'));
      break;
    }
    case 'MS_FLEXION': {
      evaluateJointAngle(ctx, leftKneeRule(170, 180, '≥ 170°（双膝全程伸直）'));
      evaluateJointAngle(ctx, rightKneeRule(170, 180, '≥ 170°（双膝全程伸直）'));
      evaluateJointAngle(ctx, leftHipRule(30, 110, '≤ 110°（骨盆前屈折叠）'));
      evaluateJointAngle(ctx, rightHipRule(30, 110, '≤ 110°（骨盆前屈折叠）'));
      break;
    }
    case 'MS_EXTENSION': {
      evaluateJointAngle(ctx, {
        id: 'left_shoulder_overhead',
        label: '左肩上举贴耳角',
        arcLabel: '左肩举',
        a: LM.LEFT_HIP,
        b: LM.LEFT_SHOULDER,
        c: LM.LEFT_WRIST,
        referenceText: '≥ 150°（双臂贴耳高举）',
        minGood: 150,
        maxGood: 180,
        goodNote: '左肩上举幅度良好。',
        attentionNote: '左臂上举未达贴耳充分伸展位。',
      });
      evaluateJointAngle(ctx, {
        id: 'right_shoulder_overhead',
        label: '右肩上举贴耳角',
        arcLabel: '右肩举',
        a: LM.RIGHT_HIP,
        b: LM.RIGHT_SHOULDER,
        c: LM.RIGHT_WRIST,
        referenceText: '≥ 150°（双臂贴耳高举）',
        minGood: 150,
        maxGood: 180,
        goodNote: '右肩上举幅度良好。',
        attentionNote: '右臂上举未达贴耳充分伸展位。',
      });
      evaluateJointAngle(ctx, {
        id: 'left_body_align',
        label: '左侧肩-髋-踝后伸角',
        arcLabel: '后伸线',
        a: LM.LEFT_SHOULDER,
        b: LM.LEFT_HIP,
        c: LM.LEFT_ANKLE,
        referenceText: '150°–180°（均匀协同后伸）',
        minGood: 150,
        maxGood: 180,
        goodNote: '整体后伸弧度处于参考范围内。',
        attentionNote: '后伸角度变化明显，注意观察是否有单节段折角代偿。',
      });
      break;
    }
  }
}

function buildSummaryText(preset: PosePresetConfig, detected: boolean, metrics: PoseMetricResult[]): string {
  if (!detected) {
    return `【AI姿态测量】${preset.titleZh}：未检测到完整人体关键点（${POSE_DISCLAIMER_ZH}）`;
  }
  const available = metrics.filter((m) => m.valueDeg !== null && m.status !== 'unavailable');
  if (available.length === 0) {
    return `【AI姿态测量】${preset.titleZh}：关键点置信度不足，暂未输出角度（${POSE_DISCLAIMER_ZH}）`;
  }
  const parts = available.map((m) => {
    const flag = m.status === 'attention' ? '（建议关注）' : '';
    return `${m.label} ${m.displayValue}${flag}`;
  });
  return `【AI姿态测量】${preset.titleZh}：${parts.join('，')}（${POSE_DISCLAIMER_ZH}）`;
}

export function analyzePoseMetrics(
  landmarks: NormalizedPoint[] | null | undefined,
  worldLandmarks: NormalizedPoint[] | null | undefined,
  presetId: PosePresetId,
  aspect = 1
): PoseAnalysisReport {
  const preset = POSE_PRESET_MAP[presetId] ?? POSE_PRESET_MAP.GENERAL;
  const safeAspect = normalizeAspect(aspect);

  if (!Array.isArray(landmarks) || landmarks.length < 33) {
    return {
      presetId: preset.id,
      presetTitle: preset.titleZh,
      cameraHint: preset.cameraHint,
      detected: false,
      visibleCount: 0,
      avgVisibility: 0,
      metrics: [],
      angleArcs: [],
      referenceLines: [],
      summaryText: buildSummaryText(preset, false, []),
      disclaimer: POSE_DISCLAIMER_ZH,
    };
  }

  let visibleCount = 0;
  let visibilitySum = 0;
  let finiteCount = 0;
  for (const pt of landmarks) {
    if (isFinitePoint(pt)) {
      finiteCount += 1;
      const vis = normalizeVisibility(pt.visibility);
      visibilitySum += vis;
      if (vis >= POSE_VISIBILITY_THRESHOLD) {
        visibleCount += 1;
      }
    }
  }

  const coreVisibleCount = CORE_INDICES.filter((idx) => isPointVisible(landmarks[idx])).length;
  const avgVisibility = finiteCount > 0 ? Math.round((visibilitySum / finiteCount) * 100) / 100 : 0;

  if (coreVisibleCount < 6 || visibleCount < 6) {
    return {
      presetId: preset.id,
      presetTitle: preset.titleZh,
      cameraHint: preset.cameraHint,
      detected: false,
      visibleCount,
      avgVisibility,
      metrics: [],
      angleArcs: [],
      referenceLines: [],
      summaryText: buildSummaryText(preset, false, []),
      disclaimer: POSE_DISCLAIMER_ZH,
    };
  }

  const ctx: MetricBuildContext = {
    landmarks,
    worldLandmarks: Array.isArray(worldLandmarks) && worldLandmarks.length >= 33 ? worldLandmarks : null,
    aspect: safeAspect,
    metrics: [],
    angleArcs: [],
    referenceLines: [],
  };

  buildPresetMetrics(ctx, preset.id);

  return {
    presetId: preset.id,
    presetTitle: preset.titleZh,
    cameraHint: preset.cameraHint,
    detected: true,
    visibleCount,
    avgVisibility,
    metrics: ctx.metrics,
    angleArcs: ctx.angleArcs,
    referenceLines: ctx.referenceLines,
    summaryText: buildSummaryText(preset, true, ctx.metrics),
    disclaimer: POSE_DISCLAIMER_ZH,
  };
}

export function appendPoseNote(existingNotes: string, summaryText: string): string {
  const trimmedSummary = summaryText.trim();
  if (!trimmedSummary) {
    return existingNotes;
  }
  const trimmedExisting = existingNotes.trim();
  if (!trimmedExisting) {
    return trimmedSummary;
  }
  if (existingNotes.includes(trimmedSummary)) {
    return existingNotes;
  }
  return `${existingNotes.trimEnd()}\n${trimmedSummary}`;
}
