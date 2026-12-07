import type { SfmaGrade, SfmaPatternCode, SfmaRootCause, SfmaSide } from '../types';

export interface SfmaTopTierConfig {
  code: SfmaPatternCode;
  order: number;
  titleZh: string;
  subtitleZh: string;
  sides: SfmaSide[];
  cues: string[];
  fnCriteria: string;
  dnHint: string;
  painSuggestions: string[];
}

export const SFMA_GRADE_META: Record<
  SfmaGrade,
  { code: SfmaGrade; labelZh: string; shortZh: string; descZh: string; badgeClass: string; activeClass: string }
> = {
  FN: {
    code: 'FN',
    labelZh: '功能正常且无痛 (FN)',
    shortZh: 'FN · 正常无痛',
    descZh: '动作质量达标且全程无任何疼痛，无需拆解。',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-sm',
  },
  FP: {
    code: 'FP',
    labelZh: '功能正常但疼痛 (FP)',
    shortZh: 'FP · 正常但痛',
    descZh: '能达到动作标准但诱发疼痛，提示局部炎症或负荷痛源。',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    activeClass: 'bg-amber-500 text-white border-amber-500 shadow-sm',
  },
  DN: {
    code: 'DN',
    labelZh: '功能障碍且无痛 (DN)',
    shortZh: 'DN · 障碍无痛',
    descZh: '动作受限/代偿但无疼痛，是 SFMA Breakouts 拆解的首要切入点！',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    activeClass: 'bg-sky-600 text-white border-sky-600 shadow-sm',
  },
  DP: {
    code: 'DP',
    labelZh: '功能障碍且疼痛 (DP)',
    shortZh: 'DP · 障碍伴痛',
    descZh: '既有动作受限又有疼痛，需谨慎执行非痛区/非承重拆解排查。',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    activeClass: 'bg-rose-600 text-white border-rose-600 shadow-sm',
  },
};

export const ROOT_CAUSE_META: Record<
  SfmaRootCause,
  { code: SfmaRootCause; titleZh: string; shortZh: string; descZh: string; badgeClass: string }
> = {
  JMD: {
    code: 'JMD',
    titleZh: '关节活动度受限 (JMD)',
    shortZh: 'JMD · 关节受限',
    descZh: '被动测试依然受限且感受为关节囊/骨性阻挡，需优先做关节松动与灵活度训练。',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  TED: {
    code: 'TED',
    titleZh: '软组织延展性受限 (TED)',
    shortZh: 'TED · 软组织紧',
    descZh: '被动单关节通过而多关节拉长位置受限，主要为肌肉筋膜张力或延展性限制。',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
  },
  SMCD: {
    code: 'SMCD',
    titleZh: '稳定性与动作控制障碍 (SMCD)',
    shortZh: 'SMCD · 控制障碍',
    descZh: '被动活动度充足但承重/主动位失稳或无法达成模式，需通过神经发育动作重建控制。',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  PAIN_REFERRAL: {
    code: 'PAIN_REFERRAL',
    titleZh: '疼痛诱发抑制 / 建议医疗转诊',
    shortZh: '疼痛阳转 / 建议转诊',
    descZh: '排除承重后主/被动依然诱发显著疼痛，建议暂停该区抗阻训练并由物理治疗师/医师评估。',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  FN: {
    code: 'FN',
    titleZh: '拆解复核功能正常 (FN)',
    shortZh: 'FN · 复核正常',
    descZh: '经详细拆解确认该路径下基础关节与控制均达标。',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};

export const SFMA_TOP_TIER_PATTERNS: SfmaTopTierConfig[] = [
  {
    code: 'CERVICAL_FLEXION',
    order: 1,
    titleZh: '颈椎屈曲',
    subtitleZh: '站立位主动下巴触及胸骨检查',
    sides: ['BILATERAL'],
    cues: ['双脚并拢站立，躯干直立不驼背', '保持嘴唇轻闭，尝试用下巴触碰胸骨柄'],
    fnCriteria: '下巴轻触胸骨、颈椎曲线柔和均匀且无痛。',
    dnHint: '若低头无法触胸，需区分伸颈肌群紧缩（TED）、下颈椎关节受限（JMD）或深层屈颈控制不足（SMCD）。',
    painSuggestions: ['颈后侧', '上斜方肌', '胸椎上段'],
  },
  {
    code: 'CERVICAL_EXTENSION',
    order: 2,
    titleZh: '颈椎伸展',
    subtitleZh: '站立位主动仰头至面部接近水平检查',
    sides: ['BILATERAL'],
    cues: ['保持站立且嘴唇闭合，胸椎勿向后反弓代偿', '尽全力抬头看天花板，观察额头与下颌连线能否接近水平'],
    fnCriteria: '面部连线距水平 ≤10°（后仰约80°+）且全程无痛。',
    dnHint: '仰头受限时，通过仰卧无承重检查区分胸锁乳突肌/前颈张力与颈椎关节卡压。',
    painSuggestions: ['颈后夹痛', '枕下肌群', '颈根部'],
  },
  {
    code: 'CERVICAL_ROTATION',
    order: 3,
    titleZh: '颈椎旋转',
    subtitleZh: '左右转头使下巴到达同侧锁骨中点上方',
    sides: ['LEFT', 'RIGHT'],
    cues: ['双肩沉肩保持不动，分别向左、向右水平转头', '观察下巴是否对齐同侧锁骨中点（约 80° 旋转）'],
    fnCriteria: '左右两侧均达约 80°、无耸肩转躯干代偿且无痛。',
    dnHint: '若站立受限而仰卧消除重力后主动/被动能转满 80°，提示站姿颈胸稳定控制障碍（SMCD）。',
    painSuggestions: ['转头同侧颈痛', '对侧斜方肌拉痛'],
  },
  {
    code: 'UE_PATTERN_1',
    order: 4,
    titleZh: '上肢模式 1（内旋伸展摸背）',
    subtitleZh: '手背沿脊柱向上触摸对侧肩胛骨下角',
    sides: ['LEFT', 'RIGHT'],
    cues: ['站立目视前方，单手从腰后背伸内旋向上摸背', '避免肩胛骨前引代偿或身体向前弯腰借力'],
    fnCriteria: '手背无痛触及或超过对侧肩胛下角。',
    dnHint: '重点拆解肩内旋活动度、胸小肌/背阔肌延展性及肩胛稳定性。',
    painSuggestions: ['肩前侧', '三角肌外侧', '肘内侧', '肩胛内缘'],
  },
  {
    code: 'UE_PATTERN_2',
    order: 5,
    titleZh: '上肢模式 2（外旋屈曲摸背）',
    subtitleZh: '手从头顶绕过颈后触摸对侧肩胛棘',
    sides: ['LEFT', 'RIGHT'],
    cues: ['单手向上举过头顶外旋屈肘向下摸对侧肩胛棘', '观察头部是否被迫前伸低头、腰椎是否大幅反弓'],
    fnCriteria: '手指顺滑触及对侧肩胛棘上方且头颈腰椎无明显代偿、无痛。',
    dnHint: '若伴随腰椎反弓，多涉及背阔肌/胸大肌（TED）、胸椎伸展（JMD）或肩外旋控制（SMCD）。',
    painSuggestions: ['肩上侧撞击痛', '腋后侧', '肘关节'],
  },
  {
    code: 'MS_FLEXION',
    order: 6,
    titleZh: '多节段屈曲',
    subtitleZh: '站立并腿直膝弯腰触摸脚尖',
    sides: ['BILATERAL'],
    cues: ['双脚完全并拢、膝关节始终保持伸直', '放松低头弯腰向下触碰脚尖，观察骨盆是否充分后移'],
    fnCriteria: '轻松触及脚尖、骶骨角 ≥70°、骨盆后移过脚跟且脊柱曲线均匀无痛。',
    dnHint: '经典“手碰不到脚尖”拆解：区分是腿后侧单/双侧组织紧、髋关节受限还是核心防倾倒引起的保护性控制障碍（SMCD）。',
    painSuggestions: ['下腰部正中', '臀部深层', '腘绳肌/膝窝'],
  },
  {
    code: 'MS_EXTENSION',
    order: 7,
    titleZh: '多节段伸展',
    subtitleZh: '站立双臂贴耳高举全身协同后仰',
    sides: ['BILATERAL'],
    cues: ['双脚并拢，手臂尽量贴耳伸直高举', '从踝、髋、骨盆到胸腰椎均匀协调向后伸展'],
    fnCriteria: '肩胛冈越过脚跟垂线、髂前上棘越过脚尖垂线、脊柱弧度均匀无折角且无痛。',
    dnHint: '若出现腰椎单一节段折角，重点拆分肩屈、胸椎伸展（JMD）与髋伸展活动度。',
    painSuggestions: ['下腰段挤痛', '肩前夹痛', '腹股沟前侧牵拉'],
  },
  {
    code: 'MS_ROTATION',
    order: 8,
    titleZh: '多节段旋转',
    subtitleZh: '双脚固定并拢全身向左/右水平转身',
    sides: ['LEFT', 'RIGHT'],
    cues: ['双脚紧贴并拢，脚尖始终朝正前方且足跟不离地', '手臂放松，全身向左或向右尽全力转头转身向后看'],
    fnCriteria: '骨盆旋转 ≥50°、胸廓叠加 ≥50°（总旋转约100°+），膝无明显内扣、重心稳且无痛。',
    dnHint: '通过坐姿（排除下肢）与仰卧胸椎/髋旋转，精准区分脊柱旋转障碍与髋关节内/外旋受限。',
    painSuggestions: ['腰侧方', '支撑髋外侧', '膝内侧扭痛'],
  },
  {
    code: 'SINGLE_LEG_STANCE',
    order: 9,
    titleZh: '单腿站立',
    subtitleZh: '睁眼与闭眼单腿抬膝 90° 平衡维持 10 秒',
    sides: ['LEFT', 'RIGHT'],
    cues: ['一侧腿屈髋屈膝 90° 抬起，先睁眼保持 10 秒', '若睁眼过关，继续闭眼测试 10 秒，观察足底抓地与骨盆侧倾'],
    fnCriteria: '睁眼及闭眼均稳固维持 10 秒以上，骨盆无明显晃动、落脚或疼痛。',
    dnHint: '单腿失稳需进一步拆解支撑侧踝背屈、骨盆外展稳定（SMCD）及前庭/本体感觉依赖。',
    painSuggestions: ['支撑侧足底/踝', '膝关节', '支撑侧臀中肌/髋'],
  },
  {
    code: 'OVERHEAD_DEEP_SQUAT',
    order: 10,
    titleZh: '过顶深蹲（SFMA 顶层）',
    subtitleZh: '双臂伸直分开高举过头顶不垫脚跟下蹲',
    sides: ['BILATERAL'],
    cues: ['双脚与肩同宽脚尖朝前，双臂伸直分开高举过头顶（略宽于肩）', '不借助脚跟垫板，缓慢下蹲至极限最低位置'],
    fnCriteria: '大腿低于水平线、双臂维持过顶投影线内、足跟不离地且全程无痛。',
    dnHint: '通过“抱胸深蹲→辅助深蹲→四足摇摆→半跪背屈”剥离上肢干扰与核心承重稳定问题。',
    painSuggestions: ['膝前侧', '髋前夹挤', '下背僵痛', '肩前侧'],
  },
];

export const SFMA_PATTERN_MAP = Object.fromEntries(
  SFMA_TOP_TIER_PATTERNS.map((p) => [p.code, p])
) as Record<SfmaPatternCode, SfmaTopTierConfig>;

export const SIDE_LABELS_ZH: Record<SfmaSide, string> = {
  BILATERAL: '双侧/整体',
  LEFT: '左侧',
  RIGHT: '右侧',
};
