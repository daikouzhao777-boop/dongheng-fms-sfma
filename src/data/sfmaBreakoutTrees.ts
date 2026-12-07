import type { SfmaPatternCode, SfmaRootCause } from '../types';

export interface BreakoutOption {
  label: string;
  hint?: string;
  nextNodeId?: string;
  conclusion?: {
    rootCause: SfmaRootCause;
    defaultTargetRegion: string;
    summary: string;
  };
}

export interface BreakoutNode {
  id: string;
  phaseTag: string;
  question: string;
  instruction: string;
  options: BreakoutOption[];
}

export interface BreakoutTree {
  patternCode: SfmaPatternCode;
  rootNodeId: string;
  nodes: Record<string, BreakoutNode>;
}

export const SFMA_BREAKOUT_TREES: Record<SfmaPatternCode, BreakoutTree> = {
  CERVICAL_FLEXION: {
    patternCode: 'CERVICAL_FLEXION',
    rootNodeId: 'cf_1',
    nodes: {
      cf_1: {
        id: 'cf_1',
        phaseTag: '非承重 · 主动测试',
        question: '仰卧位（排除重力与站姿核心支撑）主动低头，下巴能否无痛触及胸骨？',
        instruction: '让受测者仰卧屈膝放松躯干，嘴唇闭合后主动做低头收下巴动作。',
        options: [
          {
            label: '是 · 仰卧主动达标且无痛',
            hint: '站姿受限但卧姿完全恢复，提示重力负荷下的深层颈屈肌/姿势控制障碍',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '站姿颈深屈肌与胸颈段姿势稳定控制',
              summary: '承重站立位受限、消除承重后主动活动度正常，归因为稳定性与动作控制障碍（SMCD）。',
            },
          },
          {
            label: '否 · 仰卧主动仍受限（无痛）',
            nextNodeId: 'cf_2',
          },
          {
            label: '诱发颈部或上背明显疼痛',
            nextNodeId: 'cf_pain',
          },
        ],
      },
      cf_2: {
        id: 'cf_2',
        phaseTag: '非承重 · 被动测试',
        question: '由教练轻柔托住受测者后枕部做被动颈椎屈曲，下巴能否触及胸骨？',
        instruction: '受测者完全放松颈肩，教练缓慢辅助屈曲颈椎直至出现终点阻挡感。',
        options: [
          {
            label: '是 · 被动可轻松触胸（无痛）',
            hint: '被动关节活动空间完整，主动却拉不过来',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '颈深屈肌主动激活不足（仰卧屈颈控制）',
              summary: '被动角度完整但主动屈曲受限，归因为深层颈屈肌控制障碍（SMCD）。',
            },
          },
          {
            label: '否 · 被动仍受限，且在胸椎伸直/肩下沉时张力更明显',
            conclusion: {
              rootCause: 'TED',
              defaultTargetRegion: '颈后侧伸肌群、斜方肌上束及枕下软组织延展性受限',
              summary: '主被动屈曲均见软组织牵拉受限，提示软组织延展性受限（TED）。',
            },
          },
          {
            label: '否 · 被动在颈椎终点呈僵硬关节阻挡感',
            conclusion: {
              rootCause: 'JMD',
              defaultTargetRegion: '下颈椎（C4–C7）或寰枕关节屈曲活动度受限',
              summary: '被动终末呈明显关节/韧带阻挡，提示关节活动度受限（JMD）。',
            },
          },
        ],
      },
      cf_pain: {
        id: 'cf_pain',
        phaseTag: '疼痛排查 · 被动验证',
        question: '仰卧完全放松下轻柔被动屈曲颈椎，是否依然诱发原有疼痛或放射麻木？',
        instruction: '若出现任何神经放射痛、麻木或剧烈锐痛，应立即停止测试。',
        options: [
          {
            label: '是 · 被动仍诱发疼痛或牵拉放射痛',
            conclusion: {
              rootCause: 'PAIN_REFERRAL',
              defaultTargetRegion: '颈椎疼痛敏感结构（建议停止大负荷训练并转诊物理治疗）',
              summary: '非承重被动动作依然诱发疼痛，归因为疼痛阳性 / 建议医疗转诊。',
            },
          },
          {
            label: '否 · 被动完全无痛，仅主动抗阻/发力时疼痛',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '表层颈肌代偿性紧张伴发力疼痛',
              summary: '被动无痛而主动代偿诱痛，提示纠正表层代偿与重建深层控制（SMCD）。',
            },
          },
        ],
      },
    },
  },

  CERVICAL_EXTENSION: {
    patternCode: 'CERVICAL_EXTENSION',
    rootNodeId: 'ce_1',
    nodes: {
      ce_1: {
        id: 'ce_1',
        phaseTag: '非承重 · 主动测试',
        question: '仰卧位头后仰（肩胛上缘置于床沿外，教练手护头），主动后仰能否接近水平以上？',
        instruction: '确保受测者胸廓保持稳定不抬胸，观察颈椎各节段是否流畅后仰。',
        options: [
          {
            label: '是 · 仰卧主动达到完整伸展且无痛',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '站姿颈椎伸展与胸椎协同控制',
              summary: '消除站姿重力负荷后伸展恢复正常，归因为动作控制障碍（SMCD）。',
            },
          },
          {
            label: '否 · 仰卧主动仍受限（无痛）',
            nextNodeId: 'ce_2',
          },
          {
            label: '后仰过程出现颈后挤压痛或头晕',
            conclusion: {
              rootCause: 'PAIN_REFERRAL',
              defaultTargetRegion: '颈椎后柱关节/椎动脉敏感区（建议医疗排查）',
              summary: '颈椎后伸诱发挤压痛或不适症状，建议暂停后仰负荷并转诊评估。',
            },
          },
        ],
      },
      ce_2: {
        id: 'ce_2',
        phaseTag: '非承重 · 被动测试',
        question: '教练托住头部做缓慢被动后仰，颈椎伸展角度是否能够完全恢复？',
        instruction: '观察受测者是前颈侧软组织牵拉受限，还是颈椎后柱存在明显硬性卡阻。',
        options: [
          {
            label: '是 · 被动角度完整且无痛',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '颈伸展协同激活控制障碍',
              summary: '被动充分而主动不足，提示伸肌发力模式重建（SMCD）。',
            },
          },
          {
            label: '否 · 前颈（胸锁乳突肌/斜角肌）牵拉感明显阻挡',
            conclusion: {
              rootCause: 'TED',
              defaultTargetRegion: '前侧颈部肌群（胸锁乳突肌/斜角肌）延展性受限',
              summary: '主被动伸展均受前侧软组织张力限制（TED）。',
            },
          },
          {
            label: '否 · 颈后呈硬性关节卡压阻挡感',
            conclusion: {
              rootCause: 'JMD',
              defaultTargetRegion: '颈椎小关节（C2–C7）伸展活动度受限',
              summary: '被动后伸呈现关节源性受限（JMD）。',
            },
          },
        ],
      },
    },
  },

  CERVICAL_ROTATION: {
    patternCode: 'CERVICAL_ROTATION',
    rootNodeId: 'cr_1',
    nodes: {
      cr_1: {
        id: 'cr_1',
        phaseTag: '非承重 · 主动测试',
        question: '仰卧平躺固定双肩，主动向目标侧转头能否轻松达到约 80°（下巴接近对齐锁骨线）？',
        instruction: '仰卧位消除斜方肌与肩胛提肌对抗重力的持续紧张，直接评估颈部旋转。',
        options: [
          {
            label: '是 · 仰卧主动转头 ≥80° 且无痛',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '站姿颈肩稳定与姿势控制（上斜方肌过度代偿）',
              summary: '仰卧消除重力后旋转立即恢复，归因为动作控制障碍（SMCD）。',
            },
          },
          {
            label: '否 · 仰卧主动旋转依然不足 80°',
            nextNodeId: 'cr_2',
          },
          {
            label: '转头诱发疼痛',
            conclusion: {
              rootCause: 'PAIN_REFERRAL',
              defaultTargetRegion: '颈椎旋转疼痛侧关节/软组织（建议物理治疗评估）',
              summary: '非承重转头依然伴随疼痛，优先减负与专业排查。',
            },
          },
        ],
      },
      cr_2: {
        id: 'cr_2',
        phaseTag: '非承重 · 被动鉴别 (C1-C2)',
        question: '教练托头做被动颈椎旋转（以及屈颈90°下的寰枢关节旋转），角度是否能够达到 80°/45°？',
        instruction: '先在平躺中立位做被动旋转，再将颈椎完全屈曲测试 C1–C2 旋转是否各达 45°。',
        options: [
          {
            label: '是 · 被动旋转完全达标（无痛）',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '单侧颈椎旋转主动控制障碍',
              summary: '被动活动度充足但主动转不到位，归因为 SMCD。',
            },
          },
          {
            label: '否 · 屈曲旋转（C1–C2）明显不对称或受限',
            conclusion: {
              rootCause: 'JMD',
              defaultTargetRegion: '上颈椎寰枢关节（C1–C2）旋转活动度受限',
              summary: '上颈椎主导旋转受限，属于典型关节活动度受限（JMD）。',
            },
          },
          {
            label: '否 · 对侧肩颈肌肉明显拉扯限制，改变肩胛位置后改善',
            conclusion: {
              rootCause: 'TED',
              defaultTargetRegion: '对侧上斜方肌/胸锁乳突肌/肩胛提肌延展性受限',
              summary: '软组织延展不足限制末段旋转（TED）。',
            },
          },
        ],
      },
    },
  },

  UE_PATTERN_1: {
    patternCode: 'UE_PATTERN_1',
    rootNodeId: 'ue1_1',
    nodes: {
      ue1_1: {
        id: 'ue1_1',
        phaseTag: '非承重 · 主动摸背对比',
        question: '改为俯卧位（解除躯干与下肢承重稳定负荷）执行同侧手背摸对侧肩胛下角，是否达标且无痛？',
        instruction: '俯卧额头轻贴软垫，双臂先放体侧再尝试单侧内旋后伸摸背。',
        options: [
          {
            label: '是 · 俯卧主动摸及对侧肩胛下角且无痛',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '站姿肩胛与核心协同稳定控制',
              summary: '俯卧去负荷后动作恢复，提示核心与肩胛动态稳定障碍（SMCD）。',
            },
          },
          {
            label: '否 · 俯卧位仍然明显受限（无痛）',
            nextNodeId: 'ue1_2',
          },
          {
            label: '动作仍诱发肩前侧或肩峰区域疼痛',
            nextNodeId: 'ue1_pain',
          },
        ],
      },
      ue1_2: {
        id: 'ue1_2',
        phaseTag: '局部关节 · 仰卧肩外展90°被动内旋',
        question: '仰卧将肩外展 90°、屈肘 90°，固定肩胛骨前缘，被动做肩内旋是否达到 60° 以上？',
        instruction: '注意拇指轻压固定喙突防止肩胛前倾代偿，测试纯盂肱关节内旋空间。',
        options: [
          {
            label: '是 · 被动肩内旋 ≥60° 且后伸也充足',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '肩袖肌群及下斜方肌/前锯肌主动内旋后伸控制',
              summary: '被动关节与软组织活动度达标但主动摸背受限，归因 SMCD。',
            },
          },
          {
            label: '是 · 单纯肩内旋 ≥60°，但加上“肩后伸”多关节拉长即受限',
            conclusion: {
              rootCause: 'TED',
              defaultTargetRegion: '胸小肌、肱二头肌短头及前肩软组织延展性受限',
              summary: '单关节内旋正常而复合后伸受限，符合多关节软组织延展限制（TED）。',
            },
          },
          {
            label: '否 · 固定肩胛后被动肩内旋明显 < 60°',
            conclusion: {
              rootCause: 'JMD',
              defaultTargetRegion: '盂肱关节后侧关节囊及肩内旋活动度受限',
              summary: '纯盂肱关节被动内旋受限，典型关节活动度问题（JMD）。',
            },
          },
        ],
      },
      ue1_pain: {
        id: 'ue1_pain',
        phaseTag: '疼痛排查 · 主动 vs 被动',
        question: '仰卧 90/90 位轻柔被动测试肩内旋与伸展，是否依然诱发相同肩痛？',
        instruction: '如果被动状态下已经产生疼痛，请勿强行按压至末端。',
        options: [
          {
            label: '是 · 被动动作同样诱发肩痛',
            conclusion: {
              rootCause: 'PAIN_REFERRAL',
              defaultTargetRegion: '肩前侧关节囊/肩袖肌腱炎性敏感（建议物理治疗/医疗评估）',
              summary: '被动去负荷仍诱发疼痛，提示结构性疼痛或急性激惹，建议转诊。',
            },
          },
          {
            label: '否 · 被动完全无痛，仅主动内旋后伸发力时痛',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '肱骨头前移代偿与肩胛动态控制失衡',
              summary: '被动无痛说明关节空间可接受，主要为主动发力轨迹失控（SMCD）。',
            },
          },
        ],
      },
    },
  },

  UE_PATTERN_2: {
    patternCode: 'UE_PATTERN_2',
    rootNodeId: 'ue2_1',
    nodes: {
      ue2_1: {
        id: 'ue2_1',
        phaseTag: '非承重 · 仰卧屈膝摸背对比',
        question: '仰卧屈膝（锁住骨盆与腰椎反弓代偿），双侧是否能主动绕过头顶触及对侧肩胛棘且无痛？',
        instruction: '仰卧屈膝贴地，避免腰椎离开地面借力代偿。',
        options: [
          {
            label: '是 · 仰卧主动轻松达标且无痛',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '站姿核心抗伸展与过顶上肢稳定控制',
              summary: '仰卧稳定躯干后动作完成，提示站姿核心与肩带控制不足（SMCD）。',
            },
          },
          {
            label: '否 · 仰卧主动屈曲外旋依然受限',
            nextNodeId: 'ue2_2',
          },
          {
            label: '动作诱发肩关节疼痛',
            conclusion: {
              rootCause: 'PAIN_REFERRAL',
              defaultTargetRegion: '肩关节过顶撞击/肩袖疼痛（建议暂缓过顶负重并排查）',
              summary: '非承重过顶外旋仍诱发疼痛，归因为疼痛预警。',
            },
          },
        ],
      },
      ue2_2: {
        id: 'ue2_2',
        phaseTag: '局部关节 · 仰卧被动肩屈与外旋鉴别',
        question: '保持仰卧屈膝（背阔肌可选择屈髋进一步拉长/放松），被动测试“纯肩屈 170°+”与“90/90 肩外旋 90°”结果如何？',
        instruction: '比较膝贴胸放松背阔肌前后，被动肩屈过头的角度变化。',
        options: [
          {
            label: '屈膝贴胸（放松背阔肌）后肩屈达标，伸腿时受限',
            conclusion: {
              rootCause: 'TED',
              defaultTargetRegion: '背阔肌/大圆肌/胸大肌胸肋部软组织延展性受限',
              summary: '改变骨盆与下肢张力即可显著改善肩屈角度，典型软组织延展性受限（TED）。',
            },
          },
          {
            label: '无论背阔肌是否放松，被动肩外旋或肩屈均明显不足',
            conclusion: {
              rootCause: 'JMD',
              defaultTargetRegion: '盂肱关节前下囊（外旋/上举）或胸椎上段伸展关节受限',
              summary: '单关节被动活动度不足，优先关节松动与胸椎灵活度训练（JMD）。',
            },
          },
          {
            label: '被动肩屈与外旋均达标，仅主动举手摸不到肩胛棘',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '下斜方肌与前锯肌上旋控制不足',
              summary: '被动空间充分而主动受限，归因为 SMCD。',
            },
          },
        ],
      },
    },
  },

  MS_FLEXION: {
    patternCode: 'MS_FLEXION',
    rootNodeId: 'msf_1',
    nodes: {
      msf_1: {
        id: 'msf_1',
        phaseTag: '消除重力 · 坐姿并腿直膝前屈',
        question: '长坐位双腿伸直并拢、勾脚尖，双手向前能否轻松触碰或超过脚尖且无痛？',
        instruction: '坐姿消除了站立防前倾的脚踝与核心平衡恐慌，直接测试后链与骨盆折叠。',
        options: [
          {
            label: '是 · 坐姿可触及脚尖且无痛',
            hint: '坐姿能碰到脚尖而站姿碰不到，说明下肢或肌肉长度其实够用！',
            nextNodeId: 'msf_stand_smcd',
          },
          {
            label: '否 · 坐姿同样够不到脚尖（无痛）',
            nextNodeId: 'msf_2',
          },
          {
            label: '前屈引发腰背或下肢放射痛',
            conclusion: {
              rootCause: 'PAIN_REFERRAL',
              defaultTargetRegion: '腰椎屈曲敏感或坐骨神经张力异常（建议物理治疗排查）',
              summary: '坐姿非承重依然诱发疼痛，建议停止大重量弯腰训练并转诊检查。',
            },
          },
        ],
      },
      msf_stand_smcd: {
        id: 'msf_stand_smcd',
        phaseTag: '控制验证 · 站姿脚跟/脚尖垫高对比',
        question: '在站姿前屈时（尝试脚尖垫高 2cm 或微给核心协助后）是否立刻能够完成触脚尖且骨盆后移？',
        instruction: '观察重心转移受阻是否源自足底/前侧核心控制机制。',
        options: [
          {
            label: '是 · 提示典型站姿重心后移与核心防倾控制障碍',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '站姿后链离心减速与前核心防倾倒协调控制',
              summary: '长坐姿长度充足但站姿无法折叠，经典的多节段屈曲 SMCD。',
            },
          },
          {
            label: '仍觉紧绷但无痛，需巩固胸腰段核心诱导',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '负重状态下脊柱分段屈曲与骨盆后移控制',
              summary: '需通过非承重至站立的脚跟抬高/核心诱导渐进恢复控制（SMCD）。',
            },
          },
        ],
      },
      msf_2: {
        id: 'msf_2',
        phaseTag: '非承重 · 仰卧主动/被动直腿抬高对比',
        question: '仰卧做单侧“主动直腿抬高（ASLR）”及教练协助的“被动直腿抬高”，双腿能否分别达到 ≥70°–80°？',
        instruction: '分别对比左侧、右侧的主动与被动直腿抬高角度及骨盆是否翻滚。',
        options: [
          {
            label: '仰卧被动直腿抬高轻松 ≥80°，甚至主动抬高也达标',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '双侧整合姿态下的前核心稳定与骨盆屈曲协调控制',
              summary: '分拆单侧仰卧活动度正常，说明双侧承重稳定机制锁死了后链（SMCD）。',
            },
          },
          {
            label: '单侧或双侧被动直腿抬高 < 70°（屈膝后髋屈即 ≥110°）',
            conclusion: {
              rootCause: 'TED',
              defaultTargetRegion: '双侧/单侧腘绳肌、小腿三头肌或腰背筋膜延展性受限',
              summary: '屈膝释放双关节肌肉张力后髋屈恢复，确认软组织延展受限（TED）。',
            },
          },
          {
            label: '即使屈膝仰卧抱膝，髋屈曲角度依然 < 110°（伴腹股沟前挤）',
            conclusion: {
              rootCause: 'JMD',
              defaultTargetRegion: '髋关节囊屈曲活动度受限或腰椎屈曲节段僵硬',
              summary: '屈膝后单关节髋屈依然受限，归因关节活动度受限（JMD）。',
            },
          },
        ],
      },
    },
  },

  MS_EXTENSION: {
    patternCode: 'MS_EXTENSION',
    rootNodeId: 'mse_1',
    nodes: {
      mse_1: {
        id: 'mse_1',
        phaseTag: '分拆上肢 · 站立叉腰后仰对比',
        question: '双手抱胸或叉腰（去除双臂上举影响）再做全身后仰，动作幅度与腰椎弧度是否明显改善？',
        instruction: '观察不举手时，肩胛冈是否更容易越过脚跟，或者依然卡在中背/髋前侧。',
        options: [
          {
            label: '抱胸后仰立即达标！说明卡点在于双肩过顶举起',
            nextNodeId: 'mse_shoulder',
          },
          {
            label: '抱胸后仰依然严重受限或腰椎单一节段折角',
            nextNodeId: 'mse_2',
          },
          {
            label: '后仰诱发明显下腰部挤压痛',
            conclusion: {
              rootCause: 'PAIN_REFERRAL',
              defaultTargetRegion: '腰椎后伸痛敏感区（建议排查小关节或峡部并避免过伸）',
              summary: '站姿后仰直接诱发疼痛，建议暂停大弧度后伸动作。',
            },
          },
        ],
      },
      mse_shoulder: {
        id: 'mse_shoulder',
        phaseTag: '仰卧鉴别 · 被动肩屈曲测试',
        question: '仰卧屈膝贴地，双臂主动与被动向上过头贴向地面，能否无痛达到 170°+？',
        instruction: '确保下背部始终紧贴垫面不弓腰。',
        options: [
          {
            label: '被动能贴地但主动举不到位',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '过顶举臂肩胛稳定与抗肋骨外翻控制',
              summary: '肩屈空间充足而主动控制不足（SMCD）。',
            },
          },
          {
            label: '被动双肩屈曲仍受限（腰弓起才能贴地）',
            conclusion: {
              rootCause: 'TED',
              defaultTargetRegion: '背阔肌/胸肌群延展性或胸椎伸展受限',
              summary: '限制多节段伸展的主因是肩胸段软组织或关节延展不足（TED/JMD）。',
            },
          },
        ],
      },
      mse_2: {
        id: 'mse_2',
        phaseTag: '非承重 · 俯卧支撑与仰卧髋伸展 (Thomas 测试)',
        question: '俯卧肘支撑抬头（测试胸腰伸展）及仰卧床沿悬腿（Thomas 测试髋伸展），何处受限？',
        instruction: '分别评估：1）俯卧主动/被动胸椎伸展；2）床沿下垂腿大腿能否低于水平面。',
        options: [
          {
            label: '非承重俯卧伸展与床沿髋伸展均轻松达标（无痛）',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '站姿全身后仰离心控制与前链动态稳定',
              summary: '各分拆模块在非承重位均正常，归因为站姿后伸动作控制障碍（SMCD）。',
            },
          },
          {
            label: '俯卧撑起/被动抬胸时，胸椎中段僵直不弯曲且非软组织牵拉',
            conclusion: {
              rootCause: 'JMD',
              defaultTargetRegion: '胸椎中上段关节伸展活动度受限',
              summary: '胸椎主被动伸展均僵硬阻挡，属于关节活动度受限（JMD）。',
            },
          },
          {
            label: '仰卧 Thomas 测试中，大腿无法低于水平面且伸膝后改善（或拉伸感在股直肌/髂腰肌）',
            conclusion: {
              rootCause: 'TED',
              defaultTargetRegion: '髂腰肌与股直肌（髋前侧屈肌群）延展性受限',
              summary: '髋前侧屈肌张力限制骨盆前推与脊柱整体后伸（TED）。',
            },
          },
        ],
      },
    },
  },

  MS_ROTATION: {
    patternCode: 'MS_ROTATION',
    rootNodeId: 'msr_1',
    nodes: {
      msr_1: {
        id: 'msr_1',
        phaseTag: '排除下肢 · 坐姿双手抱肩胸椎旋转',
        question: '跨坐在木箱或椅子上夹紧泡沫轴（固定骨盆），双手交叉抱肩向目标侧旋转，胸椎能否转满 ≥50°？',
        instruction: '骨盆固定在坐姿后，观察单纯胸腰椎旋转是否足以达到 50° 以上且无痛。',
        options: [
          {
            label: '坐姿胸椎旋转 ≥50° 且达标（说明胸椎没问题，重点查下肢/髋旋转）',
            nextNodeId: 'msr_hip',
          },
          {
            label: '坐姿胸椎旋转仍明显 < 50°（无痛）',
            nextNodeId: 'msr_spine_passive',
          },
          {
            label: '坐姿旋转即诱发腰背疼痛',
            conclusion: {
              rootCause: 'PAIN_REFERRAL',
              defaultTargetRegion: '胸腰段旋转痛敏感区（建议医疗/康复排查）',
              summary: '隔离下肢后脊柱旋转依然诱发疼痛，建议转诊。',
            },
          },
        ],
      },
      msr_spine_passive: {
        id: 'msr_spine_passive',
        phaseTag: '非承重 · 侧卧抱膝或仰卧被动胸椎旋转',
        question: '侧卧屈髋屈膝90°夹住滚轴固定骨盆，主动和教练被动辅助向后展开肩胛，胸椎能否贴向床面？',
        instruction: '骨盆和下膝不离地，测试纯胸椎旋转的被动空间。',
        options: [
          {
            label: '被动肩胛可轻松贴床，仅主动发力不到位',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '胸椎旋转主动肌群与肋骨呼吸协同控制',
              summary: '胸椎被动旋转充足但主动转不到位（SMCD）。',
            },
          },
          {
            label: '被动依然明显卡住、胸肋紧锁且有前胸牵拉感',
            conclusion: {
              rootCause: 'JMD',
              defaultTargetRegion: '胸椎小关节及肋椎关节旋转活动度受限',
              summary: '主被动均受限，归因为胸椎旋转关节活动度受限（JMD）。',
            },
          },
        ],
      },
      msr_hip: {
        id: 'msr_hip',
        phaseTag: '非承重 · 俯卧/仰卧髋内外旋测试',
        question: '俯卧屈膝 90°（分别测量目标侧髋内旋与对侧髋外旋），两侧被动角度是否均达到 ≥40°？',
        instruction: '记住：站立向右转时，需要右髋“内旋”与左髋“外旋”共同贡献。',
        options: [
          {
            label: '仰卧/俯卧主被动髋旋转均达 ≥40°（无痛）',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '站姿多平面髋-骨盆-核心协调旋转控制',
              summary: '脊柱和髋关节在非承重位活动度均正常，归因多节段旋转 SMCD。',
            },
          },
          {
            label: '目标侧髋被动内旋或外旋明显 < 35°（硬阻挡感）',
            conclusion: {
              rootCause: 'JMD',
              defaultTargetRegion: '髋关节内旋/外旋关节囊活动度受限',
              summary: '髋关节旋转角度缺失迫使膝腰代偿，属典型 JMD。',
            },
          },
          {
            label: '屈膝下受限但伴显著臀肌/内收肌牵拉感',
            conclusion: {
              rootCause: 'TED',
              defaultTargetRegion: '髋外旋肌群（梨状肌等）或内收肌软组织紧绷',
              summary: '软组织延展限制末段旋转幅度（TED）。',
            },
          },
        ],
      },
    },
  },

  SINGLE_LEG_STANCE: {
    patternCode: 'SINGLE_LEG_STANCE',
    rootNodeId: 'sls_1',
    nodes: {
      sls_1: {
        id: 'sls_1',
        phaseTag: '视觉剥夺对比 · 睁眼 vs 闭眼',
        question: '受测者主要是在“睁眼”就站不稳，还是睁眼 10 秒通过、仅“闭眼”后立刻失衡？',
        instruction: '观察支撑脚足弓塌陷、骨盆对侧下掉（Trendelenburg征）或上身摇晃情况。',
        options: [
          {
            label: '睁眼站立能稳 10 秒，仅闭眼后无法维持',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '闭眼本体感觉与前庭/足踝深层稳定控制',
              summary: '基础关节与肌肉能力足够，主要依赖视觉代偿平衡，属本体感觉型 SMCD。',
            },
          },
          {
            label: '睁眼阶段即晃动明显或维持不到 10 秒',
            nextNodeId: 'sls_2',
          },
          {
            label: '支撑侧脚踝、膝或髋出现疼痛',
            conclusion: {
              rootCause: 'PAIN_REFERRAL',
              defaultTargetRegion: '支撑侧下肢疼痛关节（建议暂免单腿跳跃并排查痛源）',
              summary: '单腿承重引发疼痛，需先处理疼痛组织后再评估平衡。',
            },
          },
        ],
      },
      sls_2: {
        id: 'sls_2',
        phaseTag: '局部关节 · 半跪位踝背屈与抬腿侧髋屈测试',
        question: '在非单腿承重的半跪或仰卧条件下，支撑侧踝背屈（膝过脚尖 ≥10cm）与足踝内外翻、臀中肌力量是否达标？',
        instruction: '半跪贴墙测量足跟不离地时膝触墙距离，同时检查骨盆侧向支撑肌力。',
        options: [
          {
            label: '踝背屈 ≥10cm 且无痛，骨盆外展肌力良好',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '支撑侧足底短肌激活与臀中肌单腿防塌控制',
              summary: '关节活动度达标，失稳主因为单腿承重下的神经肌肉协同控制不足（SMCD）。',
            },
          },
          {
            label: '支撑侧足踝背屈或距下关节明显受限（膝触墙 < 8cm 且前踝夹紧）',
            conclusion: {
              rootCause: 'JMD',
              defaultTargetRegion: '支撑侧距小腿关节背屈活动度受限',
              summary: '足踝底层关节空间不足导致支撑基础失稳（JMD）。',
            },
          },
          {
            label: '足踝背屈受限伴显著小腿后侧（比目鱼肌/腓肠肌）紧绷拉扯',
            conclusion: {
              rootCause: 'TED',
              defaultTargetRegion: '小腿三头肌/跟腱软组织延展性受限',
              summary: '小腿后群张力限制足踝贴地稳定（TED）。',
            },
          },
        ],
      },
    },
  },

  OVERHEAD_DEEP_SQUAT: {
    patternCode: 'OVERHEAD_DEEP_SQUAT',
    rootNodeId: 'ods_1',
    nodes: {
      ods_1: {
        id: 'ods_1',
        phaseTag: '去上肢测试 · 双手交叉抱胸深蹲',
        question: '双手交叉放肩前（取消手臂过顶举起）再做全深蹲，大腿能否轻松低于水平线且足跟不离地？',
        instruction: '观察不举手时深蹲深度是否大幅改善。',
        options: [
          {
            label: '是 · 抱胸深蹲完全达标（无痛）',
            conclusion: {
              rootCause: 'TED',
              defaultTargetRegion: '过顶链条限制（背阔肌延展性 / 胸椎伸展控制，建议联合查看上肢模式 2）',
              summary: '下肢深蹲本身完全正常，受限完全来自举臂所需的胸椎伸展与背阔肌延展性。',
            },
          },
          {
            label: '否 · 抱胸深蹲依然受限或跟抬起（无痛）',
            nextNodeId: 'ods_2',
          },
          {
            label: '下蹲过程出现膝、髋或腰部疼痛',
            conclusion: {
              rootCause: 'PAIN_REFERRAL',
              defaultTargetRegion: '深蹲承重痛源部位（建议非承重四足位拆解与物理治疗排查）',
              summary: '双腿闭链深蹲出现疼痛，优先减负荷查痛源。',
            },
          },
        ],
      },
      ods_2: {
        id: 'ods_2',
        phaseTag: '脚跟垫高 / 手扶门框辅助深蹲',
        question: '手扶门框提供平衡协助，或在脚跟垫板 2–5cm 后再次深蹲，深度是否立即达标？',
        instruction: '若扶框即达标且不需垫脚跟，提示重心防后倒核心控制障碍；仅垫脚跟才达标则指向踝关节。',
        options: [
          {
            label: '手扶辅助（不垫脚跟）即轻松全蹲达标！',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '全深蹲抗后倒核心稳定与下肢协同控制',
              summary: '给予平衡辅助后各关节瞬间可蹲到底，典型闭链下蹲控制障碍（SMCD）。',
            },
          },
          {
            label: '必须垫高脚跟才能蹲到底，不垫即倒或跟起',
            nextNodeId: 'ods_ankle',
          },
          {
            label: '即使扶框+垫高脚跟，依然蹲不到大腿低于水平线',
            nextNodeId: 'ods_quadruped',
          },
        ],
      },
      ods_ankle: {
        id: 'ods_ankle',
        phaseTag: '局部关节 · 半跪位踝背屈测试',
        question: '半跪贴墙测量：脚尖距墙 10cm、脚跟不离地，膝盖能否轻松触及墙面？',
        instruction: '观察膝盖无法触墙时，是前踝阻挡还是小腿后侧紧绷。',
        options: [
          {
            label: '膝盖无法触墙，且感觉踝前方挤压阻挡',
            conclusion: {
              rootCause: 'JMD',
              defaultTargetRegion: '距小腿关节背屈活动度受限',
              summary: '踝背屈关节空间受限直接锁死深蹲小腿前倾角（JMD）。',
            },
          },
          {
            label: '膝盖无法触墙，且拉扯感集中在小腿后侧跟腱',
            conclusion: {
              rootCause: 'TED',
              defaultTargetRegion: '比目鱼肌与小腿三头肌软组织延展性受限',
              summary: '小腿后链软组织紧张限制踝背屈（TED）。',
            },
          },
          {
            label: '半跪踝背屈达标 ≥10cm，但深蹲不垫跟仍失稳',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '承重位踝背屈与胫骨前肌主动拉动控制',
              summary: '单关节空间够用，承重下未能调动踝背屈稳定模式（SMCD）。',
            },
          },
        ],
      },
      ods_quadruped: {
        id: 'ods_quadruped',
        phaseTag: '非承重 · 四足跪姿向后坐摇摆测试',
        question: '四足跪姿（去除脚踝受力）臀部缓慢向脚跟后坐，能否大腿贴小腿、腰椎保持中立？',
        instruction: '如果非承重四足后坐都卡住，则根源在髋或膝屈曲活动度。',
        options: [
          {
            label: '四足后坐轻松达标（臀贴脚跟且腰平直）',
            conclusion: {
              rootCause: 'SMCD',
              defaultTargetRegion: '站姿负重全蹲协调稳定控制',
              summary: '去除承重后髋膝屈曲均充分，主要为负重站立蹲的协调控制障碍（SMCD）。',
            },
          },
          {
            label: '四足后坐也明显卡在腹股沟或早期骨盆卷曲（仰卧被动屈髋测试也受限）',
            conclusion: {
              rootCause: 'JMD',
              defaultTargetRegion: '双侧髋关节囊屈曲或膝关节屈曲活动度受限',
              summary: '非承重与被动均受限，确认髋/膝关节活动度障碍（JMD）。',
            },
          },
        ],
      },
    },
  },
};
