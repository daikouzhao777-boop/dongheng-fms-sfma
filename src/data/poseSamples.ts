import { assetUrl } from '../lib/assetUrl';
import type { PosePresetId } from '../lib/poseMetrics';

export interface PoseSampleItem {
  id: string;
  presetId: PosePresetId;
  titleZh: string;
  tagZh: string;
  imagePath: string;
  cameraHint: string;
}

export const POSE_SAMPLES: PoseSampleItem[] = [
  {
    id: 'deep-squat',
    presetId: 'DEEP_SQUAT',
    titleZh: '深蹲（过顶深蹲）',
    tagZh: 'FMS',
    imagePath: 'images/fms/deep_squat_finish.jpg',
    cameraHint: '建议正面或侧面全身入镜，定帧下蹲最低点',
  },
  {
    id: 'hurdle-step',
    presetId: 'HURDLE_STEP',
    titleZh: '跨栏步',
    tagZh: 'FMS',
    imagePath: 'images/fms/hurdle_step_finish.jpg',
    cameraHint: '建议正面全身入镜，完整展示骨盆与支撑腿',
  },
  {
    id: 'inline-lunge',
    presetId: 'INLINE_LUNGE',
    titleZh: '直线弓箭步',
    tagZh: 'FMS',
    imagePath: 'images/fms/inline_lunge_finish.jpg',
    cameraHint: '建议侧面全身入镜，定帧后膝触板瞬间',
  },
  {
    id: 'aslr',
    presetId: 'ASLR',
    titleZh: '主动直腿上抬',
    tagZh: 'FMS',
    imagePath: 'images/fms/aslr_finish.jpg',
    cameraHint: '建议侧面仰卧全身入镜，双脚保持在画面内',
  },
  {
    id: 'overhead-deep-squat',
    presetId: 'OVERHEAD_DEEP_SQUAT',
    titleZh: '过顶深蹲（SFMA）',
    tagZh: 'SFMA',
    imagePath: 'images/sfma/overhead_deep_squat.jpg',
    cameraHint: '建议正面或侧面全身入镜，完整保留过顶双手与足踝',
  },
  {
    id: 'single-leg-stance',
    presetId: 'SINGLE_LEG_STANCE',
    titleZh: '单腿站立',
    tagZh: 'SFMA',
    imagePath: 'images/sfma/single_leg_stance.jpg',
    cameraHint: '建议正面全身入镜，观察骨盆水平与单腿支撑力线',
  },
  {
    id: 'ms-flexion',
    presetId: 'MS_FLEXION',
    titleZh: '多节段屈曲',
    tagZh: 'SFMA',
    imagePath: 'images/sfma/ms_flexion.jpg',
    cameraHint: '建议侧面全身入镜，定帧弯腰触脚尖最低点',
  },
];

export function getPoseSampleUrl(sample: PoseSampleItem): string {
  return assetUrl(sample.imagePath);
}
