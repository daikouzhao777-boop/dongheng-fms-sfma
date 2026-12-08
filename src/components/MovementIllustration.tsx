import React, { useEffect, useId, useState } from 'react';
import { ArrowRight, Maximize2, SlidersHorizontal } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { SlidingSegmentedControl } from './SlidingSegmentedControl';
import { ImageCompareCurtain } from './ImageCompareCurtain';
import { assetUrl } from '../lib/assetUrl';

interface Props {
  code: string;
  className?: string;
  compact?: boolean;
}

interface StaticPair {
  title: string;
  start: string;
  finish: string;
}

interface StaticDiptych {
  title: string;
  image: string;
}

const FMS_STATIC_PAIRS: Record<string, StaticPair> = {
  DEEP_SQUAT: {
    title: '深蹲（过顶深蹲）',
    start: assetUrl('images/fms/deep_squat_start.jpg'),
    finish: assetUrl('images/fms/deep_squat_finish.jpg'),
  },
  HURDLE_STEP: {
    title: '跨栏步',
    start: assetUrl('images/fms/hurdle_step_start.jpg'),
    finish: assetUrl('images/fms/hurdle_step_finish.jpg'),
  },
  INLINE_LUNGE: {
    title: '直线弓箭步',
    start: assetUrl('images/fms/inline_lunge_start.jpg'),
    finish: assetUrl('images/fms/inline_lunge_finish.jpg'),
  },
  SHOULDER_MOBILITY: {
    title: '肩部灵活性',
    start: assetUrl('images/fms/shoulder_mobility_start.jpg'),
    finish: assetUrl('images/fms/shoulder_mobility_finish.jpg'),
  },
  ASLR: {
    title: '主动直腿上抬（ASLR）',
    start: assetUrl('images/fms/aslr_start.jpg'),
    finish: assetUrl('images/fms/aslr_finish.jpg'),
  },
  TRUNK_STABILITY_PUSHUP: {
    title: '躯干稳定俯卧撑',
    start: assetUrl('images/fms/push_up_start.jpg'),
    finish: assetUrl('images/fms/push_up_finish.jpg'),
  },
  ROTARY_STABILITY: {
    title: '旋转稳定性',
    start: assetUrl('images/fms/rotary_stability_start.jpg'),
    finish: assetUrl('images/fms/rotary_stability_finish.jpg'),
  },
};

const SFMA_STATIC_DIPTYCHS: Record<string, StaticDiptych> = {
  CERVICAL_FLEXION: {
    title: '颈椎屈曲',
    image: assetUrl('images/sfma/cervical_flexion.jpg'),
  },
  CERVICAL_EXTENSION: {
    title: '颈椎伸展',
    image: assetUrl('images/sfma/cervical_extension.jpg'),
  },
  CERVICAL_ROTATION: {
    title: '颈椎旋转',
    image: assetUrl('images/sfma/cervical_rotation.jpg'),
  },
  UE_PATTERN_1: {
    title: '上肢模式 1（内旋伸展摸背）',
    image: assetUrl('images/sfma/ue_pattern_1.jpg'),
  },
  UE_PATTERN_2: {
    title: '上肢模式 2（外旋屈曲摸背）',
    image: assetUrl('images/sfma/ue_pattern_2.jpg'),
  },
  MS_FLEXION: {
    title: '多节段屈曲',
    image: assetUrl('images/sfma/ms_flexion.jpg'),
  },
  MS_EXTENSION: {
    title: '多节段伸展',
    image: assetUrl('images/sfma/ms_extension.jpg'),
  },
  MS_ROTATION: {
    title: '多节段旋转',
    image: assetUrl('images/sfma/ms_rotation.jpg'),
  },
  SINGLE_LEG_STANCE: {
    title: '单腿站立',
    image: assetUrl('images/sfma/single_leg_stance.jpg'),
  },
  OVERHEAD_DEEP_SQUAT: {
    title: '过顶深蹲（SFMA 顶层）',
    image: assetUrl('images/sfma/overhead_deep_squat.jpg'),
  },
  CLEARING_SHOULDER_IMPINGEMENT: {
    title: '肩部撞击排除测试',
    image: assetUrl('images/fms/clearing_shoulder_impingement.jpg'),
  },
  CLEARING_SPINAL_EXTENSION: {
    title: '脊柱伸展排除测试',
    image: assetUrl('images/fms/clearing_spinal_extension.jpg'),
  },
  CLEARING_SPINAL_FLEXION: {
    title: '脊柱屈曲排除测试',
    image: assetUrl('images/fms/clearing_spinal_flexion.jpg'),
  },
};

/**
 * 根据 FMS / SFMA 动作编码返回内置高清示例图地址，供 AI 骨骼分析一键试用。
 */
export function getMovementSampleImage(code: string): string | undefined {
  return FMS_STATIC_PAIRS[code]?.finish ?? SFMA_STATIC_DIPTYCHS[code]?.image;
}

/**
 * 运动动作图解组件：
 * - FMS 7 大核心动作展示高清 3D 质感「起始姿势 → 完成姿势」静态双图（支持点击放大灯箱与失败回退）
 * - FMS 3 项必做排除测试与 SFMA 10 大顶层模式展示 16:9 高清 3D 质感「起始 | 完成」左右双联图（支持点击放大灯箱与失败回退至 2D SVG）
 */
export const MovementIllustration: React.FC<Props> = ({ code, className = '', compact = false }) => {
  const uid = useId();
  const staticPair = FMS_STATIC_PAIRS[code];
  const staticDiptych = SFMA_STATIC_DIPTYCHS[code];
  const [failed, setFailed] = useState(false);
  const [lightbox, setLightbox] = useState<'compare' | 'start' | 'finish' | 'both' | null>(null);
  const [diptychLightbox, setDiptychLightbox] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLightbox(null);
    setDiptychLightbox(false);
  }, [code]);
  const renderScene = () => {
    switch (code) {
      case 'DEEP_SQUAT':
      case 'OVERHEAD_DEEP_SQUAT':
        return (
          <g>
            {/* Floor & Vertical Reference */}
            <line x1="36" y1="168" x2="244" y2="168" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
            <line x1="142" y1="22" x2="142" y2="168" stroke="#cbd5e1" strokeWidth="1.5" strokeDasharray="4 4" />
            {/* Overhead Dowel */}
            <line x1="102" y1="36" x2="188" y2="36" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" />
            {/* Squat Figure (Side-3/4 view) */}
            <circle cx="136" cy="68" r="10" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            {/* Arms holding dowel */}
            <polyline points="136,84 134,58 138,36" fill="none" stroke="#0f766e" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points="136,84 152,58 156,36" fill="none" stroke="#14b8a6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            {/* Torso -> Hip -> Knee -> Ankle */}
            <polyline points="136,82 110,124 156,126 144,166" fill="none" stroke="#0f766e" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="144" y1="166" x2="164" y2="166" stroke="#0f766e" strokeWidth="4" strokeLinecap="round" />
            {/* Joint nodes */}
            <circle cx="136" cy="82" r="4" fill="#14b8a6" />
            <circle cx="110" cy="124" r="4.5" fill="#14b8a6" />
            <circle cx="156" cy="126" r="4.5" fill="#14b8a6" />
            {/* Parallel thigh reference & arrow */}
            <line x1="94" y1="125" x2="176" y2="125" stroke="#0ea5e9" strokeWidth="1.5" strokeDasharray="3 3" />
            <path d="M 74 84 L 74 128 M 69 121 L 74 129 L 79 121" fill="none" stroke="#0ea5e9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <text x="194" y="40" fontSize="10" fill="#b45309" fontWeight="600">测试杆过顶</text>
            <text x="182" y="128" fontSize="10" fill="#0369a1">大腿低于水平</text>
          </g>
        );

      case 'HURDLE_STEP':
        return (
          <g>
            {/* Floor & Hurdle */}
            <line x1="36" y1="168" x2="244" y2="168" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
            <line x1="175" y1="108" x2="175" y2="168" stroke="#64748b" strokeWidth="3" />
            <line x1="160" y1="108" x2="225" y2="108" stroke="#f59e0b" strokeWidth="3" strokeDasharray="5 3" />
            {/* Standing leg & Torso */}
            <circle cx="118" cy="40" r="10" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            <line x1="88" y1="62" x2="148" y2="62" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" />
            <polyline points="118,52 118,104 114,166" fill="none" stroke="#0f766e" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="114" y1="166" x2="128" y2="166" stroke="#0f766e" strokeWidth="4" strokeLinecap="round" />
            {/* Stepping leg over hurdle */}
            <polyline points="118,104 168,84 196,118" fill="none" stroke="#14b8a6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 150 72 Q 180 62 204 94" fill="none" stroke="#0ea5e9" strokeWidth="2" strokeDasharray="3 3" />
            <circle cx="118" cy="104" r="4.5" fill="#14b8a6" />
            <circle cx="168" cy="84" r="4.5" fill="#14b8a6" />
            <text x="192" y="102" fontSize="10" fill="#b45309" fontWeight="600">胫骨高度栏杆</text>
            <text x="42" y="66" fontSize="10" fill="#0f766e">木杆水平</text>
          </g>
        );

      case 'INLINE_LUNGE':
        return (
          <g>
            {/* Floor + Narrow Board */}
            <line x1="36" y1="168" x2="244" y2="168" stroke="#94a3b8" strokeWidth="2" />
            <rect x="74" y="160" width="132" height="8" rx="2" fill="#fde68a" stroke="#d97706" strokeWidth="1.5" />
            {/* Vertical Dowel behind back (3-point contact) */}
            <line x1="138" y1="30" x2="138" y2="138" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" />
            {/* Figure */}
            <circle cx="144" cy="48" r="10" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            <line x1="142" y1="60" x2="142" y2="112" stroke="#0f766e" strokeWidth="4.5" strokeLinecap="round" />
            {/* Front leg & Rear knee touching board */}
            <polyline points="142,112 184,116 184,158" fill="none" stroke="#0f766e" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points="142,112 138,158 98,158" fill="none" stroke="#14b8a6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            {/* 3 contact dots */}
            <circle cx="138" cy="48" r="3.5" fill="#ef4444" />
            <circle cx="138" cy="78" r="3.5" fill="#ef4444" />
            <circle cx="138" cy="112" r="3.5" fill="#ef4444" />
            <text x="46" y="48" fontSize="10" fill="#b45309" fontWeight="600">三点贴杆垂直</text>
            <text x="150" y="152" fontSize="10" fill="#0369a1">后膝轻触木板</text>
          </g>
        );

      case 'SHOULDER_MOBILITY':
      case 'UE_PATTERN_1':
      case 'UE_PATTERN_2':
        return (
          <g>
            {/* Posterior Torso Outline */}
            <circle cx="140" cy="44" r="12" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            <path d="M 102 74 Q 140 66 178 74 L 168 158 L 112 158 Z" fill="#f0fdfa" stroke="#0f766e" strokeWidth="2.5" strokeLinejoin="round" />
            {/* Scapulae hints */}
            <path d="M 114 82 L 130 82 L 124 114 Z" fill="#ccfbf1" stroke="#5eead4" strokeWidth="1.5" />
            <path d="M 166 82 L 150 82 L 156 114 Z" fill="#ccfbf1" stroke="#5eead4" strokeWidth="1.5" />
            {/* Upper Arm (External rotation & flexion - Pattern 2) */}
            {code !== 'UE_PATTERN_1' && (
              <g>
                <polyline points="178,74 196,42 154,66 144,88" fill="none" stroke="#0ea5e9" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="144" cy="88" r="5" fill="#0ea5e9" />
              </g>
            )}
            {/* Lower Arm (Internal rotation & extension - Pattern 1) */}
            {code !== 'UE_PATTERN_2' && (
              <g>
                <polyline points="102,74 88,126 118,132 136,104" fill="none" stroke="#0f766e" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="136" cy="104" r="5" fill="#14b8a6" />
              </g>
            )}
            {code === 'SHOULDER_MOBILITY' && (
              <g>
                <line x1="138" y1="90" x2="142" y2="102" stroke="#ef4444" strokeWidth="2.5" strokeDasharray="2 2" />
                <text x="176" y="132" fontSize="10" fill="#be123c" fontWeight="600">测两拳距离</text>
                <text x="176" y="146" fontSize="9.5" fill="#475569">+ 撞击排除测试</text>
              </g>
            )}
            {code === 'UE_PATTERN_1' && (
              <text x="158" y="114" fontSize="10" fill="#0f766e" fontWeight="600">内旋摸对侧肩胛下角</text>
            )}
            {code === 'UE_PATTERN_2' && (
              <text x="158" y="96" fontSize="10" fill="#0369a1" fontWeight="600">外旋摸对侧肩胛棘</text>
            )}
          </g>
        );

      case 'ASLR':
        return (
          <g>
            {/* Floor + Board under knees */}
            <line x1="28" y1="158" x2="252" y2="158" stroke="#94a3b8" strokeWidth="2" />
            <rect x="132" y="148" width="22" height="10" rx="2" fill="#fde68a" stroke="#d97706" strokeWidth="1.5" />
            {/* Supine Body */}
            <circle cx="56" cy="138" r="10" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            <line x1="68" y1="144" x2="132" y2="146" stroke="#0f766e" strokeWidth="5" strokeLinecap="round" />
            {/* Flat down leg */}
            <line x1="132" y1="146" x2="226" y2="152" stroke="#0f766e" strokeWidth="4.5" strokeLinecap="round" />
            <line x1="226" y1="152" x2="226" y2="138" stroke="#0f766e" strokeWidth="3.5" strokeLinecap="round" />
            {/* Raised straight leg */}
            <line x1="132" y1="146" x2="178" y2="54" stroke="#14b8a6" strokeWidth="4.5" strokeLinecap="round" />
            <line x1="178" y1="54" x2="164" y2="48" stroke="#14b8a6" strokeWidth="3.5" strokeLinecap="round" />
            {/* Plumb line */}
            <line x1="178" y1="54" x2="178" y2="154" stroke="#ef4444" strokeWidth="2" strokeDasharray="4 3" />
            <circle cx="178" cy="148" r="3.5" fill="#ef4444" />
            <text x="184" y="84" fontSize="10" fill="#be123c" fontWeight="600">内踝垂线落点</text>
            <text x="176" y="175" fontSize="9.5" fill="#475569">对比大腿中点与髌骨上缘</text>
          </g>
        );

      case 'TRUNK_STABILITY_PUSHUP':
        return (
          <g>
            {/* Floor */}
            <line x1="28" y1="158" x2="252" y2="158" stroke="#94a3b8" strokeWidth="2" />
            {/* Plank Push-up Body */}
            <circle cx="204" cy="96" r="10" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            {/* Torso & Legs aligned straight */}
            <line x1="60" y1="148" x2="192" y2="104" stroke="#0f766e" strokeWidth="5.5" strokeLinecap="round" />
            {/* Feet */}
            <line x1="60" y1="148" x2="54" y2="158" stroke="#0f766e" strokeWidth="4" strokeLinecap="round" />
            {/* Arms pushing */}
            <polyline points="178,108 192,134 198,156" fill="none" stroke="#14b8a6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            {/* Upward arrow */}
            <path d="M 126 108 L 126 76 M 120 84 L 126 75 L 132 84" fill="none" stroke="#0ea5e9" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <text x="90" y="68" fontSize="10" fill="#0369a1" fontWeight="600">身体如平板整体推起</text>
            <text x="158" y="174" fontSize="9.5" fill="#be123c">+ 脊柱伸展排除测试</text>
          </g>
        );

      case 'ROTARY_STABILITY':
        return (
          <g>
            {/* Floor & Board */}
            <line x1="28" y1="162" x2="252" y2="162" stroke="#94a3b8" strokeWidth="2" />
            <rect x="88" y="156" width="104" height="6" rx="2" fill="#fde68a" stroke="#d97706" strokeWidth="1.5" />
            {/* Quadruped torso */}
            <circle cx="190" cy="88" r="10" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            <line x1="108" y1="96" x2="178" y2="96" stroke="#0f766e" strokeWidth="5.5" strokeLinecap="round" />
            {/* Supporting arm & leg */}
            <line x1="172" y1="98" x2="172" y2="156" stroke="#0f766e" strokeWidth="4" strokeLinecap="round" />
            <polyline points="108,98 108,154 88,154" fill="none" stroke="#0f766e" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            {/* Extended arm & leg */}
            <line x1="178" y1="96" x2="226" y2="92" stroke="#14b8a6" strokeWidth="4" strokeLinecap="round" />
            <line x1="108" y1="96" x2="54" y2="94" stroke="#14b8a6" strokeWidth="4" strokeLinecap="round" />
            {/* Directional arrows */}
            <path d="M 122 72 Q 144 64 166 72" fill="none" stroke="#0ea5e9" strokeWidth="2" strokeDasharray="3 3" />
            <text x="94" y="58" fontSize="10" fill="#0369a1" fontWeight="600">先同侧 · 再对角线</text>
            <text x="92" y="176" fontSize="9.5" fill="#be123c">+ 脊柱屈曲排除测试</text>
          </g>
        );

      case 'CERVICAL_FLEXION':
        return (
          <g>
            <line x1="40" y1="168" x2="240" y2="168" stroke="#94a3b8" strokeWidth="2" />
            <line x1="130" y1="90" x2="130" y2="168" stroke="#0f766e" strokeWidth="5.5" strokeLinecap="round" />
            {/* Neutral outline */}
            <circle cx="130" cy="54" r="13" fill="none" stroke="#cbd5e1" strokeWidth="2" strokeDasharray="3 3" />
            {/* Flexed head touching sternum */}
            <circle cx="144" cy="72" r="13" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            <path d="M 134 32 Q 168 38 164 74" fill="none" stroke="#0ea5e9" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="136" cy="86" r="4" fill="#ef4444" />
            <text x="172" y="70" fontSize="10" fill="#0369a1" fontWeight="600">下巴触及胸骨</text>
          </g>
        );

      case 'CERVICAL_EXTENSION':
        return (
          <g>
            <line x1="40" y1="168" x2="240" y2="168" stroke="#94a3b8" strokeWidth="2" />
            <line x1="140" y1="90" x2="140" y2="168" stroke="#0f766e" strokeWidth="5.5" strokeLinecap="round" />
            <circle cx="140" cy="56" r="13" fill="none" stroke="#cbd5e1" strokeWidth="2" strokeDasharray="3 3" />
            {/* Extended head looking up */}
            <circle cx="120" cy="64" r="13" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            <line x1="94" y1="48" x2="150" y2="48" stroke="#0ea5e9" strokeWidth="2" strokeDasharray="4 3" />
            <path d="M 148 36 Q 116 26 108 54" fill="none" stroke="#0ea5e9" strokeWidth="2.5" strokeLinecap="round" />
            <text x="158" y="52" fontSize="10" fill="#0369a1" fontWeight="600">面部接近水平 ≥80°</text>
          </g>
        );

      case 'CERVICAL_ROTATION':
        return (
          <g>
            {/* Top-down shoulder & head rotation view */}
            <ellipse cx="140" cy="116" rx="68" ry="22" fill="#f0fdfa" stroke="#0f766e" strokeWidth="2.5" />
            <circle cx="140" cy="108" r="22" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            {/* Nose direction turned right ~80 deg */}
            <polygon points="160,102 174,108 160,114" fill="#14b8a6" />
            <line x1="140" y1="108" x2="196" y2="108" stroke="#0ea5e9" strokeWidth="2" strokeDasharray="4 3" />
            <path d="M 140 66 Q 186 72 192 98" fill="none" stroke="#0ea5e9" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="192" cy="116" r="4" fill="#ef4444" />
            <text x="86" y="48" fontSize="10" fill="#0369a1" fontWeight="600">俯视：下巴转向锁骨中点 (≥80°)</text>
          </g>
        );

      case 'MS_FLEXION':
        return (
          <g>
            <line x1="36" y1="168" x2="244" y2="168" stroke="#94a3b8" strokeWidth="2" />
            {/* Legs straight, pelvis shifted back */}
            <line x1="138" y1="168" x2="118" y2="96" stroke="#0f766e" strokeWidth="5" strokeLinecap="round" />
            {/* Curved spine bending forward */}
            <path d="M 118 96 Q 134 64 166 96" fill="none" stroke="#0f766e" strokeWidth="5" strokeLinecap="round" />
            <circle cx="170" cy="108" r="10" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            {/* Arms reaching toes */}
            <line x1="164" y1="98" x2="152" y2="164" stroke="#14b8a6" strokeWidth="3.5" strokeLinecap="round" />
            {/* Posterior hip shift arrow */}
            <path d="M 134 86 L 94 86 M 102 81 L 92 86 L 102 91" fill="none" stroke="#0ea5e9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <text x="46" y="76" fontSize="10" fill="#0369a1" fontWeight="600">骨盆后移+直膝触脚尖</text>
          </g>
        );

      case 'MS_EXTENSION':
        return (
          <g>
            <line x1="36" y1="168" x2="244" y2="168" stroke="#94a3b8" strokeWidth="2" />
            {/* Plumb lines at heel & toe */}
            <line x1="126" y1="30" x2="126" y2="168" stroke="#cbd5e1" strokeWidth="1.5" strokeDasharray="3 3" />
            <line x1="156" y1="30" x2="156" y2="168" stroke="#cbd5e1" strokeWidth="1.5" strokeDasharray="3 3" />
            {/* Legs & anterior hip push */}
            <polyline points="128,168 158,108" fill="none" stroke="#0f766e" strokeWidth="5" strokeLinecap="round" />
            {/* Uniform spinal arc backward */}
            <path d="M 158 108 Q 144 74 116 58" fill="none" stroke="#0f766e" strokeWidth="5" strokeLinecap="round" />
            <circle cx="110" cy="54" r="9" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            {/* Arms overhead past heel line */}
            <line x1="118" y1="60" x2="86" y2="34" stroke="#14b8a6" strokeWidth="4" strokeLinecap="round" />
            <circle cx="158" cy="108" r="4.5" fill="#0ea5e9" />
            <text x="166" y="106" fontSize="10" fill="#0369a1" fontWeight="600">ASIS 过脚尖</text>
            <text x="36" y="42" fontSize="10" fill="#0f766e" fontWeight="600">肩胛过脚跟</text>
          </g>
        );

      case 'MS_ROTATION':
        return (
          <g>
            <line x1="36" y1="168" x2="244" y2="168" stroke="#94a3b8" strokeWidth="2" />
            {/* Feet together fixed */}
            <rect x="132" y="158" width="16" height="10" rx="3" fill="#0f766e" />
            <line x1="140" y1="158" x2="140" y2="96" stroke="#0f766e" strokeWidth="5" strokeLinecap="round" />
            <line x1="140" y1="96" x2="140" y2="54" stroke="#0f766e" strokeWidth="5" strokeLinecap="round" />
            <circle cx="140" cy="42" r="10" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            {/* Rotation ellipses */}
            <ellipse cx="140" cy="96" rx="28" ry="8" fill="none" stroke="#14b8a6" strokeWidth="2" strokeDasharray="4 2" />
            <ellipse cx="140" cy="64" rx="34" ry="9" fill="none" stroke="#0ea5e9" strokeWidth="2" />
            <path d="M 104 64 L 96 68 L 106 72" fill="none" stroke="#0ea5e9" strokeWidth="2" strokeLinecap="round" />
            <text x="180" y="68" fontSize="10" fill="#0369a1" fontWeight="600">胸廓 ≥50°</text>
            <text x="174" y="100" fontSize="10" fill="#0f766e" fontWeight="600">骨盆 ≥50°</text>
          </g>
        );

      case 'SINGLE_LEG_STANCE':
        return (
          <g>
            <line x1="36" y1="168" x2="244" y2="168" stroke="#94a3b8" strokeWidth="2" />
            <circle cx="136" cy="42" r="10" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            <line x1="136" y1="54" x2="136" y2="104" stroke="#0f766e" strokeWidth="5" strokeLinecap="round" />
            {/* Stance leg */}
            <line x1="136" y1="104" x2="136" y2="166" stroke="#0f766e" strokeWidth="4.5" strokeLinecap="round" />
            <line x1="136" y1="166" x2="154" y2="166" stroke="#0f766e" strokeWidth="4" strokeLinecap="round" />
            {/* Raised leg 90/90 */}
            <polyline points="136,104 176,104 176,144" fill="none" stroke="#14b8a6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <text x="184" y="106" fontSize="10" fill="#0f766e" fontWeight="600">屈髋屈膝 90°</text>
            <text x="166" y="64" fontSize="10" fill="#0369a1">睁眼/闭眼 10 秒</text>
          </g>
        );

      case 'CLEARING_SHOULDER_IMPINGEMENT':
        return (
          <g>
            <circle cx="140" cy="42" r="12" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            <path d="M 108 66 L 172 66 L 164 156 L 116 156 Z" fill="#f0fdfa" stroke="#0f766e" strokeWidth="2.5" strokeLinejoin="round" />
            <polyline points="110,74 148,108 164,68" fill="none" stroke="#14b8a6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 134 128 Q 112 114 114 90" fill="none" stroke="#0ea5e9" strokeWidth="2" markerEnd="none" />
            <circle cx="164" cy="68" r="5" fill="none" stroke="#ef4444" strokeWidth="1.8" />
            <text x="174" y="72" fontSize="10" fill="#b45309" fontWeight="600">手搭对侧肩</text>
            <text x="58" y="114" fontSize="10" fill="#0369a1">抬肘至极限</text>
          </g>
        );

      case 'CLEARING_SPINAL_EXTENSION':
        return (
          <g>
            <line x1="32" y1="158" x2="248" y2="158" stroke="#94a3b8" strokeWidth="2" />
            <polyline points="54,154 142,154 188,104 202,68" fill="none" stroke="#0f766e" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="188" y1="104" x2="206" y2="156" stroke="#14b8a6" strokeWidth="4" strokeLinecap="round" />
            <circle cx="204" cy="54" r="10" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            <line x1="118" y1="162" x2="170" y2="162" stroke="#0ea5e9" strokeWidth="1.5" strokeDasharray="3 3" />
            <text x="104" y="176" fontSize="10" fill="#0369a1" fontWeight="600">骨盆贴地 · 伸展问痛</text>
          </g>
        );

      case 'CLEARING_SPINAL_FLEXION':
        return (
          <g>
            <line x1="32" y1="158" x2="248" y2="158" stroke="#94a3b8" strokeWidth="2" />
            <polyline points="62,154 102,154 88,128" fill="none" stroke="#0f766e" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 88 128 Q 130 96 174 128 L 214 156" fill="none" stroke="#0f766e" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="182" cy="138" r="9" fill="#e2f7f5" stroke="#0f766e" strokeWidth="2.5" />
            <text x="72" y="92" fontSize="10" fill="#0369a1" fontWeight="600">臀坐脚跟 · 屈曲问痛</text>
          </g>
        );

      default:
        return null;
    }
  };

  if (staticPair && !failed) {
    return (
      <>
        <div
          className={`relative rounded-xl border border-[#102626]/10 bg-[#e8eeec]/75 ${
            compact ? 'p-2' : 'p-2.5'
          } ${className}`}
        >
          <div className="relative grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setLightbox('start')}
              aria-label={`放大查看 ${staticPair.title} 起始姿势图`}
              className="group relative overflow-hidden rounded-lg border border-[#102626]/10 bg-[#eef3f2] text-left focus:outline-none focus:ring-2 focus:ring-[#176C6B]"
            >
              <img
                src={staticPair.start}
                alt={`${staticPair.title} 起始姿势`}
                onError={() => setFailed(true)}
                className="aspect-square w-full object-cover transition duration-200 group-hover:scale-[1.03]"
              />
              <span className="pointer-events-none absolute top-1.5 left-1.5 rounded-md bg-[#0f2322]/75 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
                起始姿势
              </span>
              <span className="pointer-events-none absolute right-1.5 bottom-1.5 flex h-6 w-6 items-center justify-center rounded-md bg-white/85 text-[#0f2322] opacity-80 shadow-xs transition group-hover:opacity-100">
                <Maximize2 className="h-3.5 w-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setLightbox('finish')}
              aria-label={`放大查看 ${staticPair.title} 完成姿势图`}
              className="group relative overflow-hidden rounded-lg border border-[#102626]/10 bg-[#eef3f2] text-left focus:outline-none focus:ring-2 focus:ring-[#176C6B]"
            >
              <img
                src={staticPair.finish}
                alt={`${staticPair.title} 完成姿势`}
                onError={() => setFailed(true)}
                className="aspect-square w-full object-cover transition duration-200 group-hover:scale-[1.03]"
              />
              <span className="pointer-events-none absolute top-1.5 left-1.5 rounded-md bg-[#176C6B] px-2 py-0.5 text-[11px] font-semibold text-white shadow-xs">
                完成姿势
              </span>
              <span className="pointer-events-none absolute right-1.5 bottom-1.5 flex h-6 w-6 items-center justify-center rounded-md bg-white/85 text-[#0f2322] opacity-80 shadow-xs transition group-hover:opacity-100">
                <Maximize2 className="h-3.5 w-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setLightbox('compare')}
              aria-label={`打开 ${staticPair.title} 滑帘对照`}
              title="起止姿态滑帘对照"
              className="pressable absolute top-1/2 left-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#102626]/15 bg-white/95 text-[#176C6B] shadow-sm transition hover:bg-[#176C6B] hover:text-white"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {!compact && (
            <button
              type="button"
              onClick={() => setLightbox('compare')}
              className="pressable mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#102626]/8 bg-[#fafdfc]/85 py-1.5 text-[11px] font-semibold text-[#176C6B] transition hover:bg-white"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              拖动滑帘精细对比起止姿态
            </button>
          )}
        </div>

        <BottomSheet
          open={Boolean(lightbox)}
          onClose={() => setLightbox(null)}
          title={staticPair.title}
          subtitle="动作起止姿态高清对照"
          allowExpand
        >
          <div className="space-y-4">
            <SlidingSegmentedControl
              fullWidth
              size="sm"
              value={lightbox || 'compare'}
              onChange={(val) => setLightbox(val as 'compare' | 'start' | 'finish' | 'both')}
              options={[
                { value: 'compare', label: '滑帘对照' },
                { value: 'both', label: '双图并排' },
                { value: 'start', label: '起始' },
                { value: 'finish', label: '完成' },
              ]}
            />

            {lightbox === 'compare' && (
              <ImageCompareCurtain
                startSrc={staticPair.start}
                finishSrc={staticPair.finish}
                title={staticPair.title}
              />
            )}

            {lightbox === 'both' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="overflow-hidden rounded-2xl border border-[#102626]/10 bg-white">
                  <div className="border-b border-[#102626]/8 px-3 py-1.5 text-xs font-bold text-[#0f2322]">
                    起始姿势
                  </div>
                  <img
                    src={staticPair.start}
                    alt={`${staticPair.title} 起始姿势`}
                    className="aspect-square max-h-[58vh] w-full object-contain"
                  />
                </div>
                <div className="overflow-hidden rounded-2xl border border-[#102626]/10 bg-white">
                  <div className="border-b border-[#102626]/8 px-3 py-1.5 text-xs font-bold text-[#176C6B]">
                    完成姿势（3分标准）
                  </div>
                  <img
                    src={staticPair.finish}
                    alt={`${staticPair.title} 完成姿势`}
                    className="aspect-square max-h-[58vh] w-full object-contain"
                  />
                </div>
              </div>
            )}

            {(lightbox === 'start' || lightbox === 'finish') && (
              <div className="flex flex-col items-center">
                <img
                  src={lightbox === 'start' ? staticPair.start : staticPair.finish}
                  alt={`${staticPair.title} ${lightbox === 'start' ? '起始姿势' : '完成姿势'}`}
                  className="max-h-[64vh] w-auto rounded-2xl border border-[#102626]/10 object-contain"
                />
              </div>
            )}
          </div>
        </BottomSheet>
      </>
    );
  }

  if (staticDiptych && !failed) {
    return (
      <>
        <div
          className={`relative rounded-xl border border-[#102626]/10 bg-[#eef3f2] ${
            compact ? 'p-2' : 'p-2.5'
          } ${className}`}
        >
          <button
            type="button"
            onClick={() => setDiptychLightbox(true)}
            aria-label={`放大查看 ${staticDiptych.title} 起始与完成对照图`}
            className="group relative block w-full overflow-hidden rounded-lg border border-[#102626]/10 bg-[#eef3f2] text-left focus:outline-none focus:ring-2 focus:ring-[#176C6B]"
          >
            <img
              src={staticDiptych.image}
              alt={`${staticDiptych.title} 起始与完成对照图`}
              onError={() => setFailed(true)}
              loading="lazy"
              className="aspect-video w-full object-cover transition duration-300 group-hover:scale-[1.015]"
            />
            <span className="pointer-events-none absolute right-2 bottom-2 flex h-7 w-7 items-center justify-center rounded-md bg-white/90 text-[#0f2322] opacity-85 shadow-xs transition group-hover:opacity-100">
              <Maximize2 className="h-4 w-4" />
            </span>
          </button>
        </div>

        <BottomSheet
          open={diptychLightbox}
          onClose={() => setDiptychLightbox(false)}
          title={staticDiptych.title}
          subtitle="起始与完成高清标准对照"
          allowExpand
        >
          <div className="flex justify-center">
            <img
              src={staticDiptych.image}
              alt={`${staticDiptych.title} 起始与完成对照`}
              className="max-h-[70vh] w-full rounded-2xl border border-[#102626]/10 bg-[#eef3f2] object-contain"
            />
          </div>
        </BottomSheet>
      </>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 to-teal-50/40 ${className}`}
    >
      <svg
        viewBox="0 0 280 185"
        className={compact ? 'w-full h-32' : 'w-full h-48 sm:h-52'}
        role="img"
        aria-label={`${code} 2D 动作示意图`}
      >
        <defs>
          <pattern id={`grid-${uid}-${code}`} width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e2e8f0" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="280" height="185" fill={`url(#grid-${uid}-${code})`} opacity="0.65" />
        {renderScene()}
      </svg>
    </div>
  );
};
