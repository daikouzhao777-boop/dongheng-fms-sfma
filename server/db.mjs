import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import {
  computeFmsItemOutcome,
  summarizeFmsItems,
  generateReportForAssessment,
  hashPassword,
} from './domain.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const GUIDE_SEEDS = [
  {
    code: 'DEEP_SQUAT',
    module: 'FMS',
    title_zh: '深蹲（过顶深蹲）',
    subtitle_zh: '评估双侧对称的髋、膝、踝灵活性及胸椎与肩部过顶稳定性',
    svg_key: 'DEEP_SQUAT',
    scoring_criteria_json: JSON.stringify({
      3: '躯干与小腿平行或更直立，大腿低于水平线，双膝朝向脚尖方向，测试杆保持在双脚上方，全程无跟垫。',
      2: '仅在脚跟下方垫测试板后才能达到 3 分标准。',
      1: '即使脚跟垫高，仍无法使大腿低于水平线、躯干严重前倾或膝盖明显内扣。',
      0: '动作过程中身体任意部位出现疼痛（无论动作完成度如何均记 0 分）。',
    }),
    cue_points: '双脚与肩同宽脚尖朝前，双手握杆高举过头顶并保持肘部伸直，缓慢下蹲至最低点。',
    clearing_test_name: null,
    sort_order: 1,
  },
  {
    code: 'HURDLE_STEP',
    module: 'FMS',
    title_zh: '跨栏步',
    subtitle_zh: '评估步态中单腿支撑稳定与对侧髋屈曲/踝背屈灵活性',
    svg_key: 'HURDLE_STEP',
    scoring_criteria_json: JSON.stringify({
      3: '髋、膝、踝保持在同一矢状面，腰椎几乎无晃动，测试杆与栏杆保持水平且无触碰。',
      2: '跨栏过程髋膝踝对位轻微偏移、测试杆出现轻微晃动或腰椎小幅代偿。',
      1: '失去平衡、脚触碰栏杆/绳索、或骨盆出现明显倾斜与旋转。',
      0: '支撑侧或抬腿侧任意部位出现疼痛。',
    }),
    cue_points: '栏杆高度设为胫骨粗隆高度，双脚并拢贴近底座，木杆置于颈后肩上，一侧腿迈过栏杆轻点脚跟后收回。',
    clearing_test_name: null,
    sort_order: 2,
  },
  {
    code: 'INLINE_LUNGE',
    module: 'FMS',
    title_zh: '直线弓箭步',
    subtitle_zh: '评估狭小支撑面下的旋转稳定、髋膝踝控制与股四头肌延展性',
    svg_key: 'INLINE_LUNGE',
    scoring_criteria_json: JSON.stringify({
      3: '木杆始终贴合后脑勺、胸椎与骶骨三点并保持垂直，躯干不前倾，后膝稳稳触碰前脚跟后方的木板。',
      2: '可完成下蹲触板，但木杆脱离三点接触、躯干轻微晃动或身体失去部分垂直稳定。',
      1: '无法保持平衡、后膝无法触板或脚掌出现明显翻转代偿。',
      0: '动作过程中任一侧出现疼痛。',
    }),
    cue_points: '测量胫骨长度定站距，双脚前后踩在同一直线木板上，对侧手在上握杆贴背，垂直下蹲至后膝轻触板面。',
    clearing_test_name: null,
    sort_order: 3,
  },
  {
    code: 'SHOULDER_MOBILITY',
    module: 'FMS',
    title_zh: '肩部灵活性',
    subtitle_zh: '评估双侧肩关节内旋伸展与外旋屈曲的联合活动度及胸椎联动',
    svg_key: 'SHOULDER_MOBILITY',
    scoring_criteria_json: JSON.stringify({
      3: '两侧拳头在背后最接近的距离小于或等于 1 个手掌长度。',
      2: '两侧拳头距离在 1 到 1.5 个手掌长度之间。',
      1: '两侧拳头距离超过 1.5 个手掌长度。',
      0: '肩部灵活性测试或肩部撞击排除测试任一环节出现疼痛。',
    }),
    cue_points: '大拇指握入掌心成拳，一手从上方外旋伸展、另一手从下方内旋后伸，一步到位靠拢且避免身体反弓代偿。',
    clearing_test_name: '肩部撞击排除测试',
    sort_order: 4,
  },
  {
    code: 'ASLR',
    module: 'FMS',
    title_zh: '主动直腿上抬',
    subtitle_zh: '评估腘绳肌与小腿后侧主动柔韧性及对侧骨盆/核心稳定性',
    svg_key: 'ASLR',
    scoring_criteria_json: JSON.stringify({
      3: '抬起侧脚踝垂线落在对侧大腿中点（髂前上棘与髌骨中线）更近端位置，且贴地腿保持不动。',
      2: '抬起侧脚踝垂线落在对侧大腿中点与髌骨上缘之间。',
      1: '抬起侧脚踝垂线落在对侧髌骨下方区域，或贴地腿明显弯曲抬离垫面。',
      0: '抬腿或固定侧出现疼痛。',
    }),
    cue_points: '仰卧双腿伸直置于测试板上方，双脚勾脚尖，保持膝盖完全伸直缓慢向上抬起一侧下肢。',
    clearing_test_name: null,
    sort_order: 5,
  },
  {
    code: 'TRUNK_STABILITY_PUSHUP',
    module: 'FMS',
    title_zh: '躯干稳定俯卧撑',
    subtitle_zh: '评估矢状面封闭链上肢推力过程中核心抗伸展稳定能力',
    svg_key: 'TRUNK_STABILITY_PUSHUP',
    scoring_criteria_json: JSON.stringify({
      3: '男性拇指齐额头（女性齐下颌）位置，身体如平板一次整体推起，无塌腰或骨盆滞后。',
      2: '男性拇指退至下颌位置（女性退至锁骨水平）能完成整体平板推起。',
      1: '降阶位置下仍无法整体推起，出现明显塌腰、耸肩或核心滞后。',
      0: '俯卧撑动作或脊柱伸展排除测试（眼镜蛇撑起）出现疼痛。',
    }),
    cue_points: '俯卧准备，双脚并拢脚尖支撑，按标准手位整体用力向上推起，保证肩髋踝同步离地。',
    clearing_test_name: '脊柱伸展排除测试',
    sort_order: 6,
  },
  {
    code: 'ROTARY_STABILITY',
    module: 'FMS',
    title_zh: '旋转稳定性',
    subtitle_zh: '评估多平面四点支撑下的核心抗旋转控制与上下肢协同能力',
    svg_key: 'ROTARY_STABILITY',
    scoring_criteria_json: JSON.stringify({
      3: '可稳定完成同侧手脚伸展并在下方手肘触膝，身体保持在木板上方无明显侧倒。',
      2: '同侧动作无法完成，但能够稳定完成对角线（交叉手脚）伸展与肘触膝动作。',
      1: '对角线模式下依然出现躯干失稳、骨盆大幅偏转或无法触膝。',
      0: '测试过程或脊柱屈曲排除测试（婴儿式后坐）出现疼痛。',
    }),
    cue_points: '四足跪姿跨坐于测试木板两侧，手掌与膝盖压线对齐，按先同侧、再对角线顺序完成伸展与屈曲触碰。',
    clearing_test_name: '脊柱屈曲排除测试',
    sort_order: 7,
  },
  {
    code: 'CERVICAL_FLEXION',
    module: 'SFMA',
    title_zh: '颈椎屈曲',
    subtitle_zh: 'SFMA 顶层模式 1：主动下巴触胸骨能力与疼痛筛查',
    svg_key: 'CERVICAL_FLEXION',
    scoring_criteria_json: JSON.stringify({
      FN: '下巴可轻松触及胸骨，颈椎曲线顺滑且全程无痛。',
      FP: '能够触及胸骨，但过程中或终点出现疼痛。',
      DN: '下巴无法触及胸骨，但全程无痛（需进入颈椎屈曲 Breakouts 拆解）。',
      DP: '动作受限且伴随疼痛（需优先记录疼痛部位并评估拆解）。',
    }),
    cue_points: '站立双脚并拢，保持躯干挺直勿驼背或张口代偿，主动低头尝试用下巴轻触胸骨。',
    clearing_test_name: null,
    sort_order: 11,
  },
  {
    code: 'CERVICAL_EXTENSION',
    module: 'SFMA',
    title_zh: '颈椎伸展',
    subtitle_zh: 'SFMA 顶层模式 2：主动仰头后伸至面部接近水平能力筛查',
    svg_key: 'CERVICAL_EXTENSION',
    scoring_criteria_json: JSON.stringify({
      FN: '额头与下颌连线可接近水平面（后仰约80°以上），颈椎各节段均匀伸展且无痛。',
      FP: '达到完整后伸角度，但伴随疼痛或不适。',
      DN: '面部未接近水平或出现胸椎后仰代偿，但无痛。',
      DP: '后伸受限且诱发疼痛。',
    }),
    cue_points: '站立双脚并拢，保持嘴唇轻闭、胸廓勿过度挺起，尽可能向天花板方向抬头后仰。',
    clearing_test_name: null,
    sort_order: 12,
  },
  {
    code: 'CERVICAL_ROTATION',
    module: 'SFMA',
    title_zh: '颈椎旋转',
    subtitle_zh: 'SFMA 顶层模式 3：左右转头使下巴到达锁骨中点上方能力',
    svg_key: 'CERVICAL_ROTATION',
    scoring_criteria_json: JSON.stringify({
      FN: '主动转头约 80°，下巴基本对齐同侧锁骨中点上方且无肩部旋转代偿，全程无痛。',
      FP: '旋转角度达标，但伴随疼痛。',
      DN: '转头受限未达锁骨中点或出现耸肩/转胸代偿，但无痛。',
      DP: '旋转受限且伴随疼痛。',
    }),
    cue_points: '站立目视前方，保持双肩放松下沉不动，分别向左侧与右侧尽全力水平转头。',
    clearing_test_name: null,
    sort_order: 13,
  },
  {
    code: 'UE_PATTERN_1',
    module: 'SFMA',
    title_zh: '上肢模式 1（内旋伸展）',
    subtitle_zh: 'SFMA 顶层模式 4：手背贴背向上摸至对侧肩胛下角',
    svg_key: 'UE_PATTERN_1',
    scoring_criteria_json: JSON.stringify({
      FN: '手背顺滑沿脊柱上行触及或超过对侧肩胛下角，无耸肩或躯干前倾，全程无痛。',
      FP: '可触及对侧肩胛下角，但伴随肩或肘部疼痛。',
      DN: '未达到对侧肩胛下角或出现明显翼状肩/躯干扭转代偿，但无痛。',
      DP: '动作受限且伴随疼痛。',
    }),
    cue_points: '单侧上肢从腰后向内旋转上摸，保持对侧肩平衡，双侧分别测试。',
    clearing_test_name: null,
    sort_order: 14,
  },
  {
    code: 'UE_PATTERN_2',
    module: 'SFMA',
    title_zh: '上肢模式 2（外旋屈曲）',
    subtitle_zh: 'SFMA 顶层模式 5：举手绕过颈后摸至对侧肩胛棘',
    svg_key: 'UE_PATTERN_2',
    scoring_criteria_json: JSON.stringify({
      FN: '手掌从头顶绕过颈后顺滑触及对侧肩胛棘上方，无低头或腰椎反弓代偿，无痛。',
      FP: '可触及目标位置但肩部或颈部出现疼痛。',
      DN: '未达对侧肩胛棘或出现前伸颈、挺腰代偿，无痛。',
      DP: '动作受限且伴随疼痛。',
    }),
    cue_points: '手举过头顶后外旋屈肘向后下摸对侧肩胛棘，注意观察头部是否被迫前倾。',
    clearing_test_name: null,
    sort_order: 15,
  },
  {
    code: 'MS_FLEXION',
    module: 'SFMA',
    title_zh: '多节段屈曲',
    subtitle_zh: 'SFMA 顶层模式 6：站姿直膝体前屈触脚尖（脊柱分段屈曲+髋后移）',
    svg_key: 'MS_FLEXION',
    scoring_criteria_json: JSON.stringify({
      FN: '膝伸直触及脚尖、骶骨角达到 ≥70°、骨盆明显后移至脚跟后方、脊柱呈均匀弧线且无痛。',
      FP: '动作达标且形态正常，但伴随疼痛。',
      DN: '无法触及脚尖、骨盆不后移、或脊柱呈扁平僵直未均匀屈曲，但无痛。',
      DP: '前屈受限且伴随疼痛。',
    }),
    cue_points: '双脚并拢站立保持膝关节伸直，缓慢低头弯腰向下尝试用手指轻触脚尖。',
    clearing_test_name: null,
    sort_order: 16,
  },
  {
    code: 'MS_EXTENSION',
    module: 'SFMA',
    title_zh: '多节段伸展',
    subtitle_zh: 'SFMA 顶层模式 7：高举双臂全身后仰（肩屈170°+胸腰伸展+髋伸展）',
    svg_key: 'MS_EXTENSION',
    scoring_criteria_json: JSON.stringify({
      FN: '肩胛冈越过脚跟垂线、髂前上棘越过脚尖垂线、脊柱呈现均匀流畅后伸弧线且无痛。',
      FP: '达到后仰标准但出现腰背或肩颈疼痛。',
      DN: '肩部未打开、骨盆未前推或腰椎单一节段折角代偿，但无痛。',
      DP: '后伸受限且伴随疼痛。',
    }),
    cue_points: '双脚并拢，双臂尽量贴耳举过头顶，从脚踝到指尖协调向后伸展。',
    clearing_test_name: null,
    sort_order: 17,
  },
  {
    code: 'MS_ROTATION',
    module: 'SFMA',
    title_zh: '多节段旋转',
    subtitle_zh: 'SFMA 顶层模式 8：双脚并拢全身水平旋转（总旋转 ≥100°，含髋膝踝协同）',
    svg_key: 'MS_ROTATION',
    scoring_criteria_json: JSON.stringify({
      FN: '双脚固定不离地，骨盆旋转 ≥50°、胸廓叠加旋转 ≥50°（合计约100°以上）且重心稳定无痛。',
      FP: '旋转幅度达标但出现脊柱或下肢疼痛。',
      DN: '整体旋转明显不足 100°、出现躯干侧倾或双膝内扣失稳，但无痛。',
      DP: '旋转受限且伴随疼痛。',
    }),
    cue_points: '双脚完全并拢脚尖朝前，双臂自然垂于体侧，向左或向右尽全力水平转身向后看。',
    clearing_test_name: null,
    sort_order: 18,
  },
  {
    code: 'SINGLE_LEG_STANCE',
    module: 'SFMA',
    title_zh: '单腿站立',
    subtitle_zh: 'SFMA 顶层模式 9：评估单腿静立 10 秒的本体感觉与抗倾斜控制',
    svg_key: 'SINGLE_LEG_STANCE',
    scoring_criteria_json: JSON.stringify({
      FN: '睁眼及闭眼均能单腿屈髋屈膝90°稳定维持 10 秒，骨盆与躯干无明显晃动，无痛。',
      FP: '能稳定站立 10 秒，但支撑腿或腰髋出现疼痛。',
      DN: '睁眼或闭眼无法维持 10 秒、脚掌剧烈抓地或躯干大幅倾斜，但无痛。',
      DP: '单腿站立受限且伴随疼痛。',
    }),
    cue_points: '双脚并拢双手自然叉腰或垂放，抬起一侧腿至屈髋 90°保持 10 秒，随后测试闭眼状态。',
    clearing_test_name: null,
    sort_order: 19,
  },
  {
    code: 'OVERHEAD_DEEP_SQUAT',
    module: 'SFMA',
    title_zh: '过顶深蹲（SFMA 顶层）',
    subtitle_zh: 'SFMA 顶层模式 10：无垫高条件下双臂伸直分开高举过头顶下蹲（观察疼痛与最低深度）',
    svg_key: 'OVERHEAD_DEEP_SQUAT',
    scoring_criteria_json: JSON.stringify({
      FN: '大腿低于水平线、膝盖对齐脚尖、双臂保持上举在双脚上方、足跟不离地且无痛。',
      FP: '深蹲动作形态达标，但过程中出现疼痛。',
      DN: '深度不足、足跟抬起、躯干过度前倾或手臂前落，但无痛。',
      DP: '深蹲受限且伴随疼痛。',
    }),
    cue_points: '双脚与肩同宽，双臂伸直高举过头顶，不垫脚跟缓慢下蹲至最低点。',
    clearing_test_name: null,
    sort_order: 20,
  },
];

function daysAgoIso(days) {
  return new Date(Date.now() - days * 86400 * 1000).toISOString();
}

function seedDatabase(db) {
  // Always ensure movement_guides are up to date
  const insertGuide = db.prepare(
    `INSERT INTO movement_guides (code, module, title_zh, subtitle_zh, svg_key, scoring_criteria_json, cue_points, clearing_test_name, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(code) DO UPDATE SET
       module = excluded.module,
       title_zh = excluded.title_zh,
       subtitle_zh = excluded.subtitle_zh,
       svg_key = excluded.svg_key,
       scoring_criteria_json = excluded.scoring_criteria_json,
       cue_points = excluded.cue_points,
       clearing_test_name = excluded.clearing_test_name,
       sort_order = excluded.sort_order`
  );
  for (const g of GUIDE_SEEDS) {
    insertGuide.run(
      g.code,
      g.module,
      g.title_zh,
      g.subtitle_zh,
      g.svg_key,
      g.scoring_criteria_json,
      g.cue_points,
      g.clearing_test_name,
      g.sort_order
    );
  }

  const existingCoach = db.prepare("SELECT id FROM coaches WHERE username = 'coach'").get();
  if (existingCoach) {
    return;
  }

  const coachId = 'coach-demo-001';
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO coaches (id, username, password_hash, display_name, gym_name, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(coachId, 'coach', hashPassword('123456'), '陈教练', '动衡体能康复工作室', now);

  // Member 1: 林致远 (2 historical FMS for retest comparison)
  const m1Id = 'member-lin-001';
  db.prepare(
    `INSERT INTO members (id, coach_id, name, gender, birth_date, phone, height_cm, weight_kg, fitness_goal, injury_history_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    m1Id,
    coachId,
    '林致远',
    '男',
    '1997-04-12',
    '13800138011',
    178,
    76,
    '增肌塑形与深蹲力量提升',
    JSON.stringify(['久坐下背紧绷', '踝背屈偏紧']),
    daysAgoIso(35),
    now
  );

  const insertFmsItem = db.prepare(
    `INSERT INTO fms_items (id, assessment_id, movement_code, left_score, right_score, final_score, is_asymmetric, clearing_test_result, pain_location, media_urls_json, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const saveFmsSeedAssessment = (assessmentId, memberId, assessedAt, rawItems, notes, triggeredBy = null) => {
    const computed = rawItems.map(computeFmsItemOutcome);
    const summary = summarizeFmsItems(computed);
    db.prepare(
      `INSERT INTO assessments (id, member_id, coach_id, assessment_type, status, triggered_by_assessment_id, total_score, has_pain_flag, asymmetry_count, overall_notes, assessed_at, created_at)
       VALUES (?, ?, ?, 'FMS', 'COMPLETED', ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      assessmentId,
      memberId,
      coachId,
      triggeredBy,
      summary.totalScore,
      summary.hasPainFlag ? 1 : 0,
      summary.asymmetryCount,
      notes,
      assessedAt,
      assessedAt
    );

    for (const item of computed) {
      insertFmsItem.run(
        crypto.randomUUID(),
        assessmentId,
        item.movement_code,
        item.left_score,
        item.right_score,
        item.final_score,
        item.is_asymmetric ? 1 : 0,
        item.clearing_test_result,
        item.pain_location,
        item.media_urls_json,
        item.notes
      );
    }
    return generateReportForAssessment(db, assessmentId);
  };

  // Lin assessment 1 (30 days ago, total = 13, 2 asymmetries)
  saveFmsSeedAssessment(
    'assess-lin-fms-1',
    m1Id,
    daysAgoIso(30),
    [
      { movement_code: 'DEEP_SQUAT', final_score: 1, notes: '垫高后仍出现骨盆眨眼与足跟微抬' },
      { movement_code: 'HURDLE_STEP', left_score: 2, right_score: 2, notes: '站立侧骨盆轻微晃动' },
      { movement_code: 'INLINE_LUNGE', left_score: 2, right_score: 1, notes: '右侧弓箭步失稳明显' },
      { movement_code: 'SHOULDER_MOBILITY', left_score: 2, right_score: 2, clearing_test_result: 'NEGATIVE', notes: '' },
      { movement_code: 'ASLR', left_score: 2, right_score: 3, notes: '左侧腘绳肌稍紧' },
      { movement_code: 'TRUNK_STABILITY_PUSHUP', final_score: 2, clearing_test_result: 'NEGATIVE', notes: '' },
      { movement_code: 'ROTARY_STABILITY', left_score: 2, right_score: 2, clearing_test_result: 'NEGATIVE', notes: '' },
    ],
    '初次筛查整体基础尚可，重点突破踝背屈、左侧髋后链与右侧弓箭步单侧稳定性。'
  );

  // Lin assessment 2 (today, total = 16, 1 asymmetry)
  saveFmsSeedAssessment(
    'assess-lin-fms-2',
    m1Id,
    daysAgoIso(1),
    [
      { movement_code: 'DEEP_SQUAT', final_score: 2, notes: '4周踝关节与胸椎纠正后，垫板下蹲深度与躯干直立明显改善' },
      { movement_code: 'HURDLE_STEP', left_score: 3, right_score: 3, notes: '矢状面稳定出色' },
      { movement_code: 'INLINE_LUNGE', left_score: 2, right_score: 2, notes: '左右不对称已消除' },
      { movement_code: 'SHOULDER_MOBILITY', left_score: 2, right_score: 3, clearing_test_result: 'NEGATIVE', notes: '左侧略紧于右侧' },
      { movement_code: 'ASLR', left_score: 3, right_score: 3, notes: '双侧均达 3 分' },
      { movement_code: 'TRUNK_STABILITY_PUSHUP', final_score: 2, clearing_test_result: 'NEGATIVE', notes: '' },
      { movement_code: 'ROTARY_STABILITY', left_score: 2, right_score: 2, clearing_test_result: 'NEGATIVE', notes: '' },
    ],
    '4 周纠正训练后复测，总分由 13 分提升至 16 分，可逐步引入中大重量深蹲与硬拉。'
  );

  // Member 2: 苏婉清 (FMS with positive shoulder clearing test -> linked SFMA with Breakouts)
  const m2Id = 'member-su-002';
  db.prepare(
    `INSERT INTO members (id, coach_id, name, gender, birth_date, phone, height_cm, weight_kg, fitness_goal, injury_history_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    m2Id,
    coachId,
    '苏婉清',
    '女',
    '1994-08-23',
    '13900139022',
    164,
    55,
    '减脂塑形与肩颈体态改善',
    JSON.stringify(['右肩上举偶发酸痛', '长期伏案颈肩紧张']),
    daysAgoIso(7),
    now
  );

  const suFmsId = 'assess-su-fms-1';
  saveFmsSeedAssessment(
    suFmsId,
    m2Id,
    daysAgoIso(2),
    [
      { movement_code: 'DEEP_SQUAT', final_score: 2, notes: '过顶高举时胸椎略有代偿' },
      { movement_code: 'HURDLE_STEP', left_score: 2, right_score: 2, notes: '' },
      { movement_code: 'INLINE_LUNGE', left_score: 2, right_score: 2, notes: '' },
      {
        movement_code: 'SHOULDER_MOBILITY',
        left_score: 2,
        right_score: 1,
        clearing_test_result: 'POSITIVE',
        pain_location: '右肩前侧',
        notes: '右侧内旋摸背受限，肩撞击排除测试右侧出现前侧锐痛，记 0 分',
      },
      { movement_code: 'ASLR', left_score: 3, right_score: 3, notes: '' },
      { movement_code: 'TRUNK_STABILITY_PUSHUP', final_score: 1, clearing_test_result: 'NEGATIVE', notes: '推起时肩胛控制不足，暂停上肢推举' },
      { movement_code: 'ROTARY_STABILITY', left_score: 2, right_score: 2, clearing_test_result: 'NEGATIVE', notes: '' },
    ],
    '肩部灵活性测试触发右肩疼痛阳性预警，完测后选择将“肩部灵活性”及“俯卧撑关联上肢/胸椎模式”转入 SFMA 进一步拆解。'
  );

  const suSfmaId = 'assess-su-sfma-1';
  db.prepare(
    `INSERT INTO assessments (id, member_id, coach_id, assessment_type, status, triggered_by_assessment_id, total_score, has_pain_flag, asymmetry_count, overall_notes, assessed_at, created_at)
     VALUES (?, ?, ?, 'SFMA', 'COMPLETED', ?, NULL, 1, 0, ?, ?, ?)`
  ).run(
    suSfmaId,
    m2Id,
    coachId,
    suFmsId,
    '由 FMS 完测汇总转入，重点拆解右肩内旋疼痛与胸椎伸展受限。',
    daysAgoIso(2),
    daysAgoIso(2)
  );

  const suTopTierSeeds = [
    { pattern_code: 'CERVICAL_FLEXION', side: 'BILATERAL', grade: 'FN', pain_location: '', needs_breakout: 0, suggested_from_fms: 0, notes: '' },
    { pattern_code: 'CERVICAL_EXTENSION', side: 'BILATERAL', grade: 'FN', pain_location: '', needs_breakout: 0, suggested_from_fms: 0, notes: '' },
    { pattern_code: 'CERVICAL_ROTATION', side: 'LEFT', grade: 'FN', pain_location: '', needs_breakout: 0, suggested_from_fms: 0, notes: '' },
    { pattern_code: 'CERVICAL_ROTATION', side: 'RIGHT', grade: 'DN', pain_location: '', needs_breakout: 1, suggested_from_fms: 0, notes: '右侧末段轻度受限' },
    { pattern_code: 'UE_PATTERN_1', side: 'LEFT', grade: 'FN', pain_location: '', needs_breakout: 0, suggested_from_fms: 1, notes: '' },
    { pattern_code: 'UE_PATTERN_1', side: 'RIGHT', grade: 'DP', pain_location: '右肩前侧', needs_breakout: 1, suggested_from_fms: 1, notes: '关联 FMS 肩部灵活性阳性' },
    { pattern_code: 'UE_PATTERN_2', side: 'LEFT', grade: 'FN', pain_location: '', needs_breakout: 0, suggested_from_fms: 1, notes: '' },
    { pattern_code: 'UE_PATTERN_2', side: 'RIGHT', grade: 'FN', pain_location: '', needs_breakout: 0, suggested_from_fms: 1, notes: '' },
    { pattern_code: 'MS_FLEXION', side: 'BILATERAL', grade: 'FN', pain_location: '', needs_breakout: 0, suggested_from_fms: 0, notes: '' },
    { pattern_code: 'MS_EXTENSION', side: 'BILATERAL', grade: 'DN', pain_location: '', needs_breakout: 1, suggested_from_fms: 1, notes: '胸椎段扩展不足' },
    { pattern_code: 'MS_ROTATION', side: 'LEFT', grade: 'FN', pain_location: '', needs_breakout: 0, suggested_from_fms: 0, notes: '' },
    { pattern_code: 'MS_ROTATION', side: 'RIGHT', grade: 'FN', pain_location: '', needs_breakout: 0, suggested_from_fms: 0, notes: '' },
    { pattern_code: 'SINGLE_LEG_STANCE', side: 'LEFT', grade: 'FN', pain_location: '', needs_breakout: 0, suggested_from_fms: 0, notes: '' },
    { pattern_code: 'SINGLE_LEG_STANCE', side: 'RIGHT', grade: 'FN', pain_location: '', needs_breakout: 0, suggested_from_fms: 0, notes: '' },
    { pattern_code: 'OVERHEAD_DEEP_SQUAT', side: 'BILATERAL', grade: 'DN', pain_location: '', needs_breakout: 1, suggested_from_fms: 0, notes: '举臂略前倾' },
  ];

  const insertTopTier = db.prepare(
    `INSERT INTO sfma_top_tier_items (id, assessment_id, pattern_code, side, grade, pain_location, needs_breakout, suggested_from_fms, media_urls_json, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', ?)`
  );
  const topIds = new Map();
  for (const item of suTopTierSeeds) {
    const id = crypto.randomUUID();
    topIds.set(`${item.pattern_code}:${item.side}`, id);
    insertTopTier.run(
      id,
      suSfmaId,
      item.pattern_code,
      item.side,
      item.grade,
      item.pain_location,
      item.needs_breakout,
      item.suggested_from_fms,
      item.notes
    );
  }

  const insertBreakout = db.prepare(
    `INSERT INTO sfma_breakout_records (id, assessment_id, top_tier_item_id, pattern_code, side, decision_path_json, root_cause, target_region, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertBreakout.run(
    crypto.randomUUID(),
    suSfmaId,
    topIds.get('MS_EXTENSION:BILATERAL') ?? null,
    'MS_EXTENSION',
    'BILATERAL',
    JSON.stringify([
      { question: '仰卧被动双肩屈曲（贴床过头）是否达到 170° 以上？', answer: '是（达标且无痛）' },
      { question: '单侧肘支撑俯卧位脊柱后伸（非承重主动）是否均匀流畅？', answer: '受限（胸椎僵直）' },
      { question: '俯卧被动胸部抬起 / 胸椎伸展推压测试是否仍受限？', answer: '是（被动依旧受限）' },
    ]),
    'JMD',
    '胸椎中上段伸展活动度受限',
    '非承重主动与被动均受限，确认胸椎关节活动度受限，后续优先胸椎泡沫轴伸展与呼吸松动。',
    daysAgoIso(2)
  );
  insertBreakout.run(
    crypto.randomUUID(),
    suSfmaId,
    topIds.get('UE_PATTERN_1:RIGHT') ?? null,
    'UE_PATTERN_1',
    'RIGHT',
    JSON.stringify([
      { question: '仰卧位非承重主动肩内旋 + 伸展是否无痛达到 60° 以上？', answer: '仍诱发右肩前侧疼痛' },
      { question: '仰卧位被动肩关节内旋（90°外展位）是否依然伴随疼痛？', answer: '是（被动诱发疼痛）' },
    ]),
    'PAIN_REFERRAL',
    '右肩前侧关节囊及肩袖（建议暂停过头推举并物理治疗筛查）',
    '主被动内旋均伴随疼痛，暂不做大负荷上肢训练。',
    daysAgoIso(2)
  );

  generateReportForAssessment(db, suSfmaId);

  // Member 3: 张浩然 (clean member with 0 assessments)
  db.prepare(
    `INSERT INTO members (id, coach_id, name, gender, birth_date, phone, height_cm, weight_kg, fitness_goal, injury_history_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'member-zhang-003',
    coachId,
    '张浩然',
    '男',
    '1991-11-05',
    '13700137033',
    175,
    72,
    '半程马拉松备赛与膝关节伤病预防',
    JSON.stringify(['左膝跑后偶有轻微弹响']),
    daysAgoIso(1),
    now
  );
}

export function initDb(dbPath) {
  const resolvedPath = dbPath || path.join(__dirname, '..', 'data', 'fms_sfma.sqlite');
  const dataDir = path.dirname(resolvedPath);
  const uploadsDir = path.join(dataDir, 'uploads');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  db.exec(schemaSql);
  const assessmentCols = db.prepare('PRAGMA table_info(assessments)').all();
  if (!assessmentCols.some((c) => c.name === 'suggested_patterns_json')) {
    db.exec("ALTER TABLE assessments ADD COLUMN suggested_patterns_json TEXT NOT NULL DEFAULT '[]'");
  }
  seedDatabase(db);

  return { db, uploadsDir };
}
