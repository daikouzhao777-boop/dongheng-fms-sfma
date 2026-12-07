import type { FmsMovementCode, SfmaPatternCode } from '../types';

export type FmsClearingCode =
  | 'CLEARING_SHOULDER_IMPINGEMENT'
  | 'CLEARING_SPINAL_EXTENSION'
  | 'CLEARING_SPINAL_FLEXION';

export interface FmsMovementConfig {
  code: FmsMovementCode;
  order: number;
  titleZh: string;
  subtitleZh: string;
  bilateral: boolean;
  hasClearing: boolean;
  clearingCode?: FmsClearingCode;
  clearingTitle?: string;
  clearingCues?: string;
  clearingBilateral?: boolean;
  clearingSteps?: string[];
  cues: string[];
  rubric: Record<3 | 2 | 1 | 0, string>;
  painTagSuggestions: string[];
  suggestedSfma: SfmaPatternCode[];
}

export const FMS_MOVEMENTS: FmsMovementConfig[] = [
  {
    code: 'DEEP_SQUAT',
    order: 1,
    titleZh: '深蹲（过顶深蹲）',
    subtitleZh: '整体评估双侧髋、膝、踝对称灵活性与胸椎、肩部过顶稳定性',
    bilateral: false,
    hasClearing: false,
    cues: [
      '双脚与肩同宽、脚尖朝正前方，贴于地面。',
      '双手握测试杆置于头顶并调整握距使肘成 90°，随后完全向上推直手臂。',
      '保持躯干尽可能直立、脚跟贴地，缓慢下蹲至最低深度。',
    ],
    rubric: {
      3: '躯干与小腿平行或更直立，大腿低于水平线，膝盖与脚尖同向，测试杆保持在双脚投影上方。',
      2: '脚跟垫测试板后能够达到 3 分的所有动作标准。',
      1: '垫高脚跟后仍无法达到大腿低于水平线、躯干严重前倾或膝内扣。',
      0: '动作过程中任何部位出现疼痛（无论动作幅度如何均记 0 分）。',
    },
    painTagSuggestions: ['膝前侧', '腹股沟/髋前侧', '下背部', '踝前侧夹挤', '肩部'],
    suggestedSfma: ['OVERHEAD_DEEP_SQUAT', 'MS_FLEXION'],
  },
  {
    code: 'HURDLE_STEP',
    order: 2,
    titleZh: '跨栏步',
    subtitleZh: '评估单腿动态支撑稳定性与对侧髋屈曲、踝背屈灵活性',
    bilateral: true,
    hasClearing: false,
    cues: [
      '横杆高度调至受测者胫骨粗隆（膝下突起）水平。',
      '双脚并拢脚尖贴近底座，测试杆置于颈后肩上保持水平。',
      '单腿抬起跨过栏杆轻点脚跟（不承重）后原路收回。',
    ],
    rubric: {
      3: '髋、膝、踝保持在同一矢状面，腰椎几乎无晃动，测试杆与栏杆维持平行。',
      2: '可完成跨步，但髋膝踝对位有偏移、测试杆晃动或腰椎轻微代偿。',
      1: '脚触碰栏杆或绳索、失去平衡或骨盆出现明显倾斜与旋转。',
      0: '支撑侧或跨越侧出现疼痛。',
    },
    painTagSuggestions: ['支撑侧髋外侧', '抬腿侧腹股沟', '腰骶部', '膝关节'],
    suggestedSfma: ['SINGLE_LEG_STANCE', 'OVERHEAD_DEEP_SQUAT'],
  },
  {
    code: 'INLINE_LUNGE',
    order: 3,
    titleZh: '直线弓箭步',
    subtitleZh: '评估窄支撑面下的前后向减速稳定、骨盆控制与髋屈伸延展性',
    bilateral: true,
    hasClearing: false,
    cues: [
      '站距等于测试者地面至胫骨粗隆的距离，双脚前后踩在同一直线木板上。',
      '前侧腿对侧手在上握住木杆，使木杆紧贴后脑勺、胸椎及骶骨三点。',
      '垂直向下蹲至后膝轻触前脚跟后方的木板，再稳健站起。',
    ],
    rubric: {
      3: '木杆三点接触不分离且保持垂直，躯干无晃动前倾，后膝准确触板。',
      2: '完成下蹲触板但三点脱离、躯干轻微前后摆动或出现轻微不稳。',
      1: '失去平衡踩出木板、后膝无法触板或脚掌外翻代偿。',
      0: '弓箭步动作过程中出现疼痛。',
    },
    painTagSuggestions: ['前侧膝髌骨周', '后侧大腿前群 / 股四头肌', '大脚趾/足踝', '下背部'],
    suggestedSfma: ['SINGLE_LEG_STANCE', 'OVERHEAD_DEEP_SQUAT'],
  },
  {
    code: 'SHOULDER_MOBILITY',
    order: 4,
    titleZh: '肩部灵活性',
    subtitleZh: '评估双侧肩关节内旋伸展与外旋屈曲的联合活动度',
    bilateral: true,
    hasClearing: true,
    clearingCode: 'CLEARING_SHOULDER_IMPINGEMENT',
    clearingTitle: '肩部撞击排除测试',
    clearingCues: '请会员将手掌搭在对侧肩膀上，随后主动将手肘尽量向上抬高至极限，观察肩前/外侧是否出现疼痛。',
    clearingBilateral: true,
    clearingSteps: [
      '自然站立或坐姿，将一侧手掌平搭在对侧肩膀上方。',
      '保持手掌紧贴对侧肩不松开，主动将该侧手肘尽量向上抬高至极限。',
      '左右两侧分别测试，询问肩前/外侧是否出现夹挤或疼痛；任一侧有痛即判阳性（主动作记 0 分）。',
    ],
    cues: [
      '先测量受测者手掌长度（腕横纹至中指尖）。',
      '大拇指包入掌心握拳，上方手从头后外旋下摸，下方手从腰后内旋上摸，一步到位停住。',
      '测量左右测试时“上方手”所在的一侧（如左手在上测左侧），最后必须加做肩部撞击排除测试。',
    ],
    rubric: {
      3: '两拳最近点距离 ≤ 1 个手掌长度，且肩部撞击排除测试为阴性。',
      2: '两拳最近点距离在 1 至 1.5 个手掌长度之间，且排除测试为阴性。',
      1: '两拳最近点距离 > 1.5 个手掌长度。',
      0: '肩部灵活性测试或“肩部撞击排除测试”出现疼痛（阳性直接记 0 分）。',
    },
    painTagSuggestions: ['右肩前侧', '左肩前侧', '肩峰外侧', '肩胛骨内缘', '上臂后侧'],
    suggestedSfma: ['UE_PATTERN_1', 'UE_PATTERN_2'],
  },
  {
    code: 'ASLR',
    order: 5,
    titleZh: '主动直腿上抬',
    subtitleZh: '评估主动髋屈曲柔韧性与对侧骨盆/核心抗伸展稳定能力',
    bilateral: true,
    hasClearing: false,
    cues: [
      '受测者仰卧，膝窝下方垫放测试板，双脚并拢勾脚尖。',
      '保持双膝完全伸直，一侧腿主动向上直腿抬起至极限，对侧腿脚后跟紧贴板面。',
      '以抬起腿内踝垂线落点与固定腿大腿中点、髌骨上缘的位置关系评分。',
    ],
    rubric: {
      3: '抬起腿脚踝垂线落在固定腿大腿中点（髂前上棘与髌骨连线中点）与髂前上棘之间。',
      2: '脚踝垂线落在大腿中点与髌骨上缘（膝盖骨上方）之间。',
      1: '脚踝垂线落在髌骨下方，或贴地腿出现屈膝/离开测试板代偿。',
      0: '抬腿过程或固定腿出现疼痛。',
    },
    painTagSuggestions: ['大腿后侧拉痛', '腹股沟夹挤', '下腰部酸痛', '膝窝拉扯痛'],
    suggestedSfma: ['MS_FLEXION', 'SINGLE_LEG_STANCE'],
  },
  {
    code: 'TRUNK_STABILITY_PUSHUP',
    order: 6,
    titleZh: '躯干稳定俯卧撑',
    subtitleZh: '评估矢状面核心抗伸展稳定性与上肢闭链推力协同',
    bilateral: false,
    hasClearing: true,
    clearingCode: 'CLEARING_SPINAL_EXTENSION',
    clearingTitle: '脊柱伸展排除测试',
    clearingCues: '会员保持俯卧，双手放在肩下方撑起上半身（眼镜蛇式/麦肯基伸展），骨盆贴床，观察腰背部是否产生疼痛。',
    clearingBilateral: false,
    clearingSteps: [
      '受测者俯卧于垫面，双腿并拢伸直，双手掌置于双肩正下方。',
      '保持髋部与骨盆始终紧贴垫面不抬起，双臂缓慢伸直撑起上半身（眼镜蛇式伸展）。',
      '询问腰背部是否诱发疼痛或卡压感；出现疼痛即判阳性（主动作记 0 分）。',
    ],
    cues: [
      '俯卧准备，双脚并拢勾脚尖，男性拇指对齐额头（女性对齐下颌）位置做 3 分起始位。',
      '收紧腹部与臀部，将身体如同一块平板整体推起，若失败可降阶退手位测 2 分标准。',
      '完成测试后必须执行“脊柱伸展排除测试”。',
    ],
    rubric: {
      3: '男性拇指齐额头（女性齐下颌）位置能够整体平板推起，腰椎无塌陷滞后。',
      2: '男性拇指退至下颌（女性退至锁骨）位置能够整体平板推起。',
      1: '降阶位置下仍无法整体推起，出现腰椎明显塌陷或身体波浪式起立。',
      0: '俯卧撑测试或“脊柱伸展排除测试”出现疼痛（阳性直接记 0 分）。',
    },
    painTagSuggestions: ['下腰部正中', '肩前侧', '腕关节', '颈肩交界'],
    suggestedSfma: ['MS_EXTENSION', 'CERVICAL_EXTENSION'],
  },
  {
    code: 'ROTARY_STABILITY',
    order: 7,
    titleZh: '旋转稳定性',
    subtitleZh: '评估四足支撑下的多平面躯干抗旋转控制与核心转移稳定',
    bilateral: true,
    hasClearing: true,
    clearingCode: 'CLEARING_SPINAL_FLEXION',
    clearingTitle: '脊柱屈曲排除测试',
    clearingCues: '四足跪姿向后坐于脚跟上（婴儿式/祈祷式拉伸），双臂前伸贴地，观察腰背或髋部是否出现疼痛。',
    clearingBilateral: false,
    clearingSteps: [
      '从四足跪姿开始，双手正对双肩、双膝正对双髋。',
      '保持双手向前伸直贴地，臀部缓慢向后坐落贴向脚跟（婴儿式拉伸），胸部靠近大腿。',
      '询问腰背、臀部或髋部是否出现疼痛；出现疼痛即判阳性（主动作记 0 分）。',
    ],
    cues: [
      '四足跪姿跨坐于测试木板两侧，双肩正对双手，双髋正对双膝。',
      '先尝试同侧手脚同时伸展并回收在木板上方肘触膝（3 分标准）；失败则改测对角线（交叉手脚）。',
      '左右两侧分别评估，结束后必须完成“脊柱屈曲排除测试”。',
    ],
    rubric: {
      3: '能够稳定完成同侧手脚完全伸展与肘触膝，身体保持在木板正上方不侧倒。',
      2: '同侧动作失稳，但能稳定完成对角线交叉手脚伸展与肘触膝。',
      1: '对角线模式下依然出现躯干剧烈晃动、骨盆失稳或无法完成触膝。',
      0: '旋转稳定性测试或“脊柱屈曲排除测试”出现疼痛（阳性直接记 0 分）。',
    },
    painTagSuggestions: ['腰背部侧方', '支撑侧肩部', '支撑侧膝盖', '骨盆骶髂关节'],
    suggestedSfma: ['MS_FLEXION', 'MS_ROTATION'],
  },
];

export const FMS_MOVEMENT_MAP = Object.fromEntries(
  FMS_MOVEMENTS.map((m) => [m.code, m])
) as Record<FmsMovementCode, FmsMovementConfig>;

export interface FmsClearingTestConfig {
  code: FmsClearingCode;
  parentCode: FmsMovementCode;
  parentTitle: string;
  titleZh: string;
  subtitleZh: string;
  bilateral: boolean;
  steps: string[];
  rubricLines: string[];
}

export const FMS_CLEARING_TESTS: FmsClearingTestConfig[] = FMS_MOVEMENTS.filter(
  (m): m is FmsMovementConfig & { clearingCode: FmsClearingCode; clearingTitle: string } =>
    Boolean(m.hasClearing && m.clearingCode && m.clearingTitle)
).map((m) => ({
  code: m.clearingCode,
  parentCode: m.code,
  parentTitle: m.titleZh,
  titleZh: m.clearingTitle,
  subtitleZh: `配套主动作：FMS #${m.order} ${m.titleZh}${m.clearingBilateral ? '（左右双侧均需测试）' : '（整体对称测试）'}`,
  bilateral: Boolean(m.clearingBilateral),
  steps: m.clearingSteps ?? [m.clearingCues ?? '按标准姿势完成终端活动，询问是否诱发疼痛。'],
  rubricLines: [
    '阴性（无痛）：终端被动/主动拉伸无明显疼痛或夹挤感，主动作保留原测量得分。',
    `阳性（有痛）：出现疼痛或明显夹挤不适，无论主动作原有分值如何，「${m.titleZh}」直接记为 0 分并标注痛点。`,
  ],
}));
