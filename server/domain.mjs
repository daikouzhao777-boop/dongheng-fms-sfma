import crypto from 'node:crypto';

export const FMS_MOVEMENT_META = {
  DEEP_SQUAT: {
    code: 'DEEP_SQUAT',
    nameZh: '深蹲（过顶深蹲）',
    bilateral: false,
    hasClearing: false,
    clearingName: null,
    sortOrder: 1,
    suggestedSfma: ['OVERHEAD_DEEP_SQUAT', 'MS_FLEXION'],
  },
  HURDLE_STEP: {
    code: 'HURDLE_STEP',
    nameZh: '跨栏步',
    bilateral: true,
    hasClearing: false,
    clearingName: null,
    sortOrder: 2,
    suggestedSfma: ['SINGLE_LEG_STANCE', 'OVERHEAD_DEEP_SQUAT'],
  },
  INLINE_LUNGE: {
    code: 'INLINE_LUNGE',
    nameZh: '直线弓箭步',
    bilateral: true,
    hasClearing: false,
    clearingName: null,
    sortOrder: 3,
    suggestedSfma: ['SINGLE_LEG_STANCE', 'OVERHEAD_DEEP_SQUAT'],
  },
  SHOULDER_MOBILITY: {
    code: 'SHOULDER_MOBILITY',
    nameZh: '肩部灵活性',
    bilateral: true,
    hasClearing: true,
    clearingName: '肩部撞击排除测试',
    sortOrder: 4,
    suggestedSfma: ['UE_PATTERN_1', 'UE_PATTERN_2'],
  },
  ASLR: {
    code: 'ASLR',
    nameZh: '主动直腿上抬',
    bilateral: true,
    hasClearing: false,
    clearingName: null,
    sortOrder: 5,
    suggestedSfma: ['MS_FLEXION', 'SINGLE_LEG_STANCE'],
  },
  TRUNK_STABILITY_PUSHUP: {
    code: 'TRUNK_STABILITY_PUSHUP',
    nameZh: '躯干稳定俯卧撑',
    bilateral: false,
    hasClearing: true,
    clearingName: '脊柱伸展排除测试',
    sortOrder: 6,
    suggestedSfma: ['MS_EXTENSION', 'CERVICAL_EXTENSION'],
  },
  ROTARY_STABILITY: {
    code: 'ROTARY_STABILITY',
    nameZh: '旋转稳定性',
    bilateral: true,
    hasClearing: true,
    clearingName: '脊柱屈曲排除测试',
    sortOrder: 7,
    suggestedSfma: ['MS_FLEXION', 'MS_ROTATION'],
  },
};

export const SFMA_PATTERN_META = {
  CERVICAL_FLEXION: { code: 'CERVICAL_FLEXION', nameZh: '颈椎屈曲', sides: ['BILATERAL'], sortOrder: 1 },
  CERVICAL_EXTENSION: { code: 'CERVICAL_EXTENSION', nameZh: '颈椎伸展', sides: ['BILATERAL'], sortOrder: 2 },
  CERVICAL_ROTATION: { code: 'CERVICAL_ROTATION', nameZh: '颈椎旋转', sides: ['LEFT', 'RIGHT'], sortOrder: 3 },
  UE_PATTERN_1: { code: 'UE_PATTERN_1', nameZh: '上肢模式 1（内旋伸展）', sides: ['LEFT', 'RIGHT'], sortOrder: 4 },
  UE_PATTERN_2: { code: 'UE_PATTERN_2', nameZh: '上肢模式 2（外旋屈曲）', sides: ['LEFT', 'RIGHT'], sortOrder: 5 },
  MS_FLEXION: { code: 'MS_FLEXION', nameZh: '多节段屈曲', sides: ['BILATERAL'], sortOrder: 6 },
  MS_EXTENSION: { code: 'MS_EXTENSION', nameZh: '多节段伸展', sides: ['BILATERAL'], sortOrder: 7 },
  MS_ROTATION: { code: 'MS_ROTATION', nameZh: '多节段旋转', sides: ['LEFT', 'RIGHT'], sortOrder: 8 },
  SINGLE_LEG_STANCE: { code: 'SINGLE_LEG_STANCE', nameZh: '单腿站立', sides: ['LEFT', 'RIGHT'], sortOrder: 9 },
  OVERHEAD_DEEP_SQUAT: { code: 'OVERHEAD_DEEP_SQUAT', nameZh: '过顶深蹲', sides: ['BILATERAL'], sortOrder: 10 },
};

export const ROOT_CAUSE_LABELS = {
  JMD: '关节活动度受限 (JMD)',
  TED: '软组织延展性受限 (TED)',
  SMCD: '稳定性与动作控制障碍 (SMCD)',
  PAIN_REFERRAL: '疼痛引发功能抑制 / 建议医疗或物理治疗转诊',
  FN: '功能正常且无痛 (FN)',
};

export const SIDE_LABELS = {
  BILATERAL: '双侧/整体',
  LEFT: '左侧',
  RIGHT: '右侧',
};

export function hashPassword(password) {
  const salt = crypto.randomBytes(8).toString('hex');
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, expected] = String(storedHash).split(':');
  if (!salt || !expected || !/^[0-9a-f]+$/i.test(expected)) return false;
  const actualBuf = crypto.scryptSync(password, salt, 32);
  const expectedBuf = Buffer.from(expected, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function sanitizeMediaUrls(rawUrls) {
  if (!Array.isArray(rawUrls)) return [];
  return rawUrls.filter((u) => typeof u === 'string' && /^\/uploads\/[A-Za-z0-9._-]+$/.test(u));
}

function parseFmsScoreValue(val, fieldName) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isInteger(num) || num < 0 || num > 3) {
    throw Object.assign(new Error(`${fieldName} 必须为 0 到 3 的整数`), { statusCode: 400 });
  }
  return num;
}

export function computeFmsItemOutcome(rawItem) {
  const meta = FMS_MOVEMENT_META[rawItem?.movement_code];
  if (!meta) {
    throw Object.assign(new Error(`未知的 FMS 动作编码: ${rawItem?.movement_code}`), { statusCode: 400 });
  }

  const clearing = meta.hasClearing
    ? (rawItem.clearing_test_result === 'POSITIVE' || rawItem.clearing_test_result === 'NEGATIVE'
        ? rawItem.clearing_test_result
        : 'NA')
    : 'NA';

  let leftScore = null;
  let rightScore = null;
  let finalScore = null;
  let isAsymmetric = false;

  if (meta.bilateral) {
    leftScore = parseFmsScoreValue(rawItem.left_score, '左侧得分');
    rightScore = parseFmsScoreValue(rawItem.right_score, '右侧得分');
    if (clearing === 'POSITIVE' || leftScore === 0 || rightScore === 0) {
      finalScore = 0;
    } else if (leftScore !== null && rightScore !== null) {
      finalScore = Math.min(leftScore, rightScore);
    }
    if (leftScore !== null && rightScore !== null) {
      isAsymmetric = leftScore !== rightScore;
    }
  } else {
    const rawFinal = parseFmsScoreValue(rawItem.final_score, '动作得分');
    if (clearing === 'POSITIVE' || rawFinal === 0) {
      finalScore = 0;
    } else {
      finalScore = rawFinal;
    }
    isAsymmetric = false;
  }

  const hasPain = clearing === 'POSITIVE' || finalScore === 0;

  return {
    movement_code: rawItem.movement_code,
    left_score: leftScore,
    right_score: rightScore,
    final_score: finalScore,
    is_asymmetric: isAsymmetric,
    clearing_test_result: clearing,
    pain_location: hasPain ? String(rawItem.pain_location ?? '').trim() : '',
    media_urls_json: JSON.stringify(sanitizeMediaUrls(rawItem.media_urls)),
    notes: String(rawItem.notes ?? '').trim(),
    has_pain: hasPain,
  };
}

export function recomputeSfmaPainFlag(db, assessmentId) {
  const hasTopPain = Boolean(
    db
      .prepare("SELECT 1 FROM sfma_top_tier_items WHERE assessment_id = ? AND grade IN ('FP', 'DP') LIMIT 1")
      .get(assessmentId)
  );
  const hasBreakoutPain = Boolean(
    db
      .prepare("SELECT 1 FROM sfma_breakout_records WHERE assessment_id = ? AND root_cause = 'PAIN_REFERRAL' LIMIT 1")
      .get(assessmentId)
  );
  const flag = hasTopPain || hasBreakoutPain ? 1 : 0;
  db.prepare('UPDATE assessments SET has_pain_flag = ? WHERE id = ?').run(flag, assessmentId);
  return Boolean(flag);
}

export function summarizeFmsItems(items) {
  let totalScore = 0;
  let scoredCount = 0;
  let asymmetryCount = 0;
  let hasPainFlag = false;

  for (const item of items) {
    if (item.final_score !== null && item.final_score !== undefined) {
      totalScore += Number(item.final_score);
      scoredCount += 1;
    }
    if (item.is_asymmetric) {
      asymmetryCount += 1;
    }
    if (item.clearing_test_result === 'POSITIVE' || item.final_score === 0) {
      hasPainFlag = true;
    }
  }

  return {
    totalScore: scoredCount > 0 ? totalScore : null,
    asymmetryCount,
    hasPainFlag,
  };
}

export function mapFmsToSuggestedSfmaPatterns(movementCodes) {
  const suggested = new Set();
  for (const code of movementCodes) {
    const meta = FMS_MOVEMENT_META[code];
    if (meta) {
      for (const pattern of meta.suggestedSfma) {
        suggested.add(pattern);
      }
    }
  }
  return Array.from(suggested);
}

export function safeJsonParse(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

export function generateReportForAssessment(db, assessmentId) {
  const assessment = db.prepare('SELECT * FROM assessments WHERE id = ?').get(assessmentId);
  if (!assessment) {
    throw new Error('评估记录不存在');
  }
  const member = db.prepare('SELECT * FROM members WHERE id = ?').get(assessment.member_id);
  const coach = db.prepare('SELECT display_name, gym_name FROM coaches WHERE id = ?').get(assessment.coach_id);

  // Previous completed assessment of the same type for retest delta comparison
  const previousAssessment = db
    .prepare(
      `SELECT * FROM assessments
       WHERE member_id = ? AND assessment_type = ? AND status = 'COMPLETED' AND id != ?
         AND (assessed_at < ? OR (assessed_at = ? AND created_at < ?))
       ORDER BY assessed_at DESC, created_at DESC LIMIT 1`
    )
    .get(
      assessment.member_id,
      assessment.assessment_type,
      assessment.id,
      assessment.assessed_at,
      assessment.assessed_at,
      assessment.created_at
    );

  let summary = {
    assessmentId: assessment.id,
    assessmentType: assessment.assessment_type,
    assessedAt: assessment.assessed_at,
    member: {
      id: member.id,
      name: member.name,
      gender: member.gender,
      heightCm: member.height_cm,
      weightKg: member.weight_kg,
      fitnessGoal: member.fitness_goal,
      injuryHistory: safeJsonParse(member.injury_history_json, []),
    },
    coach: {
      displayName: coach?.display_name ?? '评估教练',
      gymName: coach?.gym_name ?? '运动评估工作室',
    },
    overallNotes: assessment.overall_notes,
    hasPainFlag: Boolean(assessment.has_pain_flag),
    triggeredByAssessmentId: assessment.triggered_by_assessment_id,
    fms: null,
    sfma: null,
    linkedFms: null,
    linkedSfmaList: [],
    retestComparison: null,
  };

  const recommendations = [];

  if (assessment.assessment_type === 'FMS') {
    const items = db
      .prepare('SELECT * FROM fms_items WHERE assessment_id = ?')
      .all(assessment.id)
      .sort((a, b) => (FMS_MOVEMENT_META[a.movement_code]?.sortOrder ?? 99) - (FMS_MOVEMENT_META[b.movement_code]?.sortOrder ?? 99))
      .map((row) => ({
        ...row,
        nameZh: FMS_MOVEMENT_META[row.movement_code]?.nameZh ?? row.movement_code,
        bilateral: Boolean(FMS_MOVEMENT_META[row.movement_code]?.bilateral),
        clearingName: FMS_MOVEMENT_META[row.movement_code]?.clearingName ?? null,
        is_asymmetric: Boolean(row.is_asymmetric),
        media_urls: safeJsonParse(row.media_urls_json, []),
      }));

    const painItems = items.filter((i) => i.final_score === 0 || i.clearing_test_result === 'POSITIVE');
    const asymmetricItems = items.filter((i) => i.is_asymmetric);
    const score1Items = items.filter((i) => i.final_score === 1);

    summary.fms = {
      totalScore: assessment.total_score ?? 0,
      maxScore: 21,
      asymmetryCount: assessment.asymmetry_count,
      items,
      painItems: painItems.map((i) => ({
        movement_code: i.movement_code,
        nameZh: i.nameZh,
        pain_location: i.pain_location || '未注明具体部位',
        clearing_test_result: i.clearing_test_result,
      })),
      asymmetricItems: asymmetricItems.map((i) => ({
        movement_code: i.movement_code,
        nameZh: i.nameZh,
        left_score: i.left_score,
        right_score: i.right_score,
      })),
    };

    // Linked SFMA assessments triggered by this FMS
    const linkedSfma = db
      .prepare("SELECT id, status, assessed_at FROM assessments WHERE triggered_by_assessment_id = ? ORDER BY assessed_at DESC")
      .all(assessment.id);
    summary.linkedSfmaList = linkedSfma;

    if (previousAssessment) {
      const prevItems = db.prepare('SELECT * FROM fms_items WHERE assessment_id = ?').all(previousAssessment.id);
      const prevMap = new Map(prevItems.map((p) => [p.movement_code, p]));
      summary.retestComparison = {
        previousAssessmentId: previousAssessment.id,
        previousAssessedAt: previousAssessment.assessed_at,
        previousTotalScore: previousAssessment.total_score ?? 0,
        totalScoreDelta: (assessment.total_score ?? 0) - (previousAssessment.total_score ?? 0),
        previousAsymmetryCount: previousAssessment.asymmetry_count,
        asymmetryDelta: assessment.asymmetry_count - previousAssessment.asymmetry_count,
        itemDeltas: items.map((item) => {
          const prev = prevMap.get(item.movement_code);
          const prevFinal = prev?.final_score ?? null;
          return {
            movement_code: item.movement_code,
            nameZh: item.nameZh,
            previousScore: prevFinal,
            currentScore: item.final_score,
            delta: prevFinal !== null && item.final_score !== null ? item.final_score - prevFinal : null,
          };
        }),
      };
    }

    // Generate prioritized Chinese corrective recommendations
    if (painItems.length > 0) {
      recommendations.push({
        priority: 1,
        level: '红灯优先 · 疼痛处理',
        title: `共发现 ${painItems.length} 项疼痛或排除测试阳性项，建议转入 SFMA 拆解或医疗排查`,
        detail: `涉及动作：${painItems.map((i) => `${i.nameZh}${i.pain_location ? `（${i.pain_location}）` : ''}`).join('、')}。在无痛前请暂停对应负重冲击动作。`,
      });
    }
    if (asymmetricItems.length > 0) {
      recommendations.push({
        priority: 2,
        level: '黄灯纠正 · 消除左右不对称',
        title: `优先平衡 ${asymmetricItems.length} 项左右两侧动作差异`,
        detail: `涉及动作：${asymmetricItems.map((i) => `${i.nameZh}（左 ${i.left_score} 分 / 右 ${i.right_score} 分）`).join('、')}。训练初期应以弱侧为基准安排单侧纠正训练。`,
      });
    }
    if (score1Items.length > 0) {
      recommendations.push({
        priority: 3,
        level: '模式重建 · 1 分动作突破',
        title: `针对 ${score1Items.length} 项功能受限动作（1 分）先恢复基础模式`,
        detail: `涉及动作：${score1Items.map((i) => i.nameZh).join('、')}。遵循“灵活性优先于稳定性”原则，先做关节/软组织放松，再做动作模式重构。`,
      });
    }
    if (painItems.length === 0 && asymmetricItems.length === 0 && (assessment.total_score ?? 0) >= 14) {
      recommendations.push({
        priority: 4,
        level: '绿灯强化 · 负荷进阶',
        title: '整体动作质量良好（总分 ≥ 14 且无痛无不对称），可按健身目标逐步增加负重与专项体能训练',
        detail: '建议每 4–6 周进行一次 FMS 复测，持续监测高负荷周期下的动作稳定性。',
      });
    } else if (recommendations.length === 0) {
      recommendations.push({
        priority: 4,
        level: '基础夯实',
        title: '建议先围绕较低分动作进行灵活性与核心稳定性基础训练，2–4 周后复测对比',
        detail: '在保持动作无痛的前提下，逐步将动作质量提升至 2 分以上。',
      });
    }
  } else {
    // SFMA report
    const topTierItems = db
      .prepare('SELECT * FROM sfma_top_tier_items WHERE assessment_id = ?')
      .all(assessment.id)
      .sort((a, b) => (SFMA_PATTERN_META[a.pattern_code]?.sortOrder ?? 99) - (SFMA_PATTERN_META[b.pattern_code]?.sortOrder ?? 99))
      .map((row) => ({
        ...row,
        nameZh: SFMA_PATTERN_META[row.pattern_code]?.nameZh ?? row.pattern_code,
        sideLabel: SIDE_LABELS[row.side] ?? row.side,
        needs_breakout: Boolean(row.needs_breakout),
        suggested_from_fms: Boolean(row.suggested_from_fms),
        media_urls: safeJsonParse(row.media_urls_json, []),
      }));

    const breakouts = db
      .prepare('SELECT * FROM sfma_breakout_records WHERE assessment_id = ? ORDER BY created_at ASC')
      .all(assessment.id)
      .map((row) => ({
        ...row,
        patternNameZh: SFMA_PATTERN_META[row.pattern_code]?.nameZh ?? row.pattern_code,
        sideLabel: SIDE_LABELS[row.side] ?? row.side,
        rootCauseLabel: ROOT_CAUSE_LABELS[row.root_cause] ?? row.root_cause,
        decision_path: safeJsonParse(row.decision_path_json, []),
      }));

    const counts = { FN: 0, FP: 0, DN: 0, DP: 0 };
    for (const item of topTierItems) {
      if (counts[item.grade] !== undefined) counts[item.grade] += 1;
    }

    const rootCauseCounts = { JMD: 0, TED: 0, SMCD: 0, PAIN_REFERRAL: 0, FN: 0 };
    for (const b of breakouts) {
      if (rootCauseCounts[b.root_cause] !== undefined) rootCauseCounts[b.root_cause] += 1;
    }

    summary.sfma = {
      counts,
      topTierItems,
      breakouts,
      rootCauseCounts,
    };

    if (assessment.triggered_by_assessment_id) {
      const fms = db.prepare('SELECT id, total_score, assessed_at, has_pain_flag FROM assessments WHERE id = ?').get(assessment.triggered_by_assessment_id);
      if (fms) {
        const fmsPain = db
          .prepare("SELECT movement_code, pain_location, clearing_test_result FROM fms_items WHERE assessment_id = ? AND (final_score = 0 OR clearing_test_result = 'POSITIVE')")
          .all(fms.id)
          .map((r) => ({ ...r, nameZh: FMS_MOVEMENT_META[r.movement_code]?.nameZh ?? r.movement_code }));
        summary.linkedFms = { ...fms, painItems: fmsPain };
      }
    }

    if (previousAssessment) {
      const prevTop = db
        .prepare('SELECT pattern_code, side, grade FROM sfma_top_tier_items WHERE assessment_id = ?')
        .all(previousAssessment.id);
      const prevMap = new Map(prevTop.map((r) => [`${r.pattern_code}:${r.side}`, r.grade]));
      const previousCounts = { FN: 0, FP: 0, DN: 0, DP: 0 };
      const currentOverlapCounts = { FN: 0, FP: 0, DN: 0, DP: 0 };
      let comparedSlotCount = 0;

      for (const item of topTierItems) {
        const key = `${item.pattern_code}:${item.side}`;
        const prevGrade = prevMap.get(key);
        if (prevGrade && previousCounts[prevGrade] !== undefined && currentOverlapCounts[item.grade] !== undefined) {
          previousCounts[prevGrade] += 1;
          currentOverlapCounts[item.grade] += 1;
          comparedSlotCount += 1;
        }
      }

      summary.retestComparison = {
        previousAssessmentId: previousAssessment.id,
        previousAssessedAt: previousAssessment.assessed_at,
        comparedSlotCount,
        previousCounts,
        currentOverlapCounts,
        fnDelta: currentOverlapCounts.FN - previousCounts.FN,
        fpDelta: currentOverlapCounts.FP - previousCounts.FP,
        dnDelta: currentOverlapCounts.DN - previousCounts.DN,
        dpDelta: currentOverlapCounts.DP - previousCounts.DP,
      };
    }

    const painReferrals = breakouts.filter((b) => b.root_cause === 'PAIN_REFERRAL');
    const jmdTed = breakouts.filter((b) => b.root_cause === 'JMD' || b.root_cause === 'TED');
    const smcd = breakouts.filter((b) => b.root_cause === 'SMCD');
    const fpItems = topTierItems.filter((i) => i.grade === 'FP');
    const breakoutKeys = new Set(breakouts.map((b) => `${b.pattern_code}:${b.side}`));
    const unresolvedDp = topTierItems.filter((i) => i.grade === 'DP' && !breakoutKeys.has(`${i.pattern_code}:${i.side}`));
    const unresolvedDn = topTierItems.filter((i) => i.grade === 'DN' && !breakoutKeys.has(`${i.pattern_code}:${i.side}`));

    if (painReferrals.length > 0 || fpItems.length > 0 || unresolvedDp.length > 0) {
      recommendations.push({
        priority: 1,
        level: '第一顺位 · 疼痛控制与医疗筛查',
        title: '存在疼痛阳性路径、FP 或未拆解 DP 疼痛模式，优先保护性减负并排查疼痛源',
        detail: `${[
          ...painReferrals.map((b) => `${b.patternNameZh}(${b.sideLabel}) → ${b.target_region || '建议物理治疗/医疗转诊'}`),
          ...unresolvedDp.map(
            (i) =>
              `${i.nameZh}(${i.sideLabel}) 评估为 DP（障碍伴痛${i.pain_location ? `：${i.pain_location}` : ''}，尚待谨慎非承重拆解或医疗排查）`
          ),
          ...fpItems.map(
            (i) => `${i.nameZh}(${i.sideLabel}) 评估为 FP（功能正常但疼痛${i.pain_location ? `：${i.pain_location}` : ''}）`
          ),
        ].join('；')}。`,
      });
    }
    if (unresolvedDn.length > 0) {
      recommendations.push({
        priority: 2,
        level: '待完成拆解 · 无痛功能障碍 (DN)',
        title: `尚有 ${unresolvedDn.length} 项 DN 无痛功能障碍未录入 Breakouts 拆解，需先完成根因定位`,
        detail: `待拆解项：${unresolvedDn.map((i) => `${i.nameZh}(${i.sideLabel})`).join('、')}。完成“承重→非承重、主动→被动”拆解前，建议暂勿直接针对该模式叠加高负荷负重。`,
      });
    }
    if (jmdTed.length > 0) {
      recommendations.push({
        priority: 3,
        level: '第二顺位 · 解决活动度受限 (JMD / TED)',
        title: `共定位 ${jmdTed.length} 处关节或软组织活动度障碍，需先“恢复活动空间”`,
        detail: `重点目标区域：${jmdTed.map((b) => `${b.target_region || b.patternNameZh}（${b.root_cause}）`).join('、')}。建议结合关节松动、呼吸肋骨重置与软组织伸展训练。`,
      });
    }
    if (smcd.length > 0) {
      recommendations.push({
        priority: 4,
        level: '第三顺位 · 重建动作控制与稳定 (SMCD)',
        title: `共定位 ${smcd.length} 处神经肌肉控制障碍，被动活动度正常但主动模式失稳`,
        detail: `重点模式：${smcd.map((b) => `${b.target_region || b.patternNameZh}(${b.sideLabel})`).join('、')}。建议利用“降低负荷/非承重→半跪位→站立位”的神经发育序列重建控制。`,
      });
    }
    if (
      recommendations.length === 0 &&
      topTierItems.length > 0 &&
      counts.FP === 0 &&
      counts.DN === 0 &&
      counts.DP === 0
    ) {
      recommendations.push({
        priority: 5,
        level: '整体追踪建议',
        title:
          topTierItems.length < 15
            ? `本次专项实测 ${topTierItems.length} 项模式均呈 FN（正常无痛），可按专项目标逐步恢复常规训练`
            : '顶层模式整体稳定，可结合 FMS 动作评分开展周期性力量与耐力进阶训练',
        detail: '如在训练中再次诱发疼痛，请及时复查对应顶层模式。',
      });
    }
  }

  const existing = db.prepare('SELECT id, share_token FROM assessment_reports WHERE assessment_id = ?').get(assessmentId);
  const reportId = existing?.id ?? crypto.randomUUID();
  const shareToken = existing?.share_token ?? crypto.randomBytes(16).toString('hex');
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO assessment_reports (id, assessment_id, summary_json, recommendations_json, share_token, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(assessment_id) DO UPDATE SET
       summary_json = excluded.summary_json,
       recommendations_json = excluded.recommendations_json,
       created_at = excluded.created_at`
  ).run(reportId, assessmentId, JSON.stringify(summary), JSON.stringify(recommendations), shareToken, now);

  return {
    id: reportId,
    assessment_id: assessmentId,
    share_token: shareToken,
    created_at: now,
    summary,
    recommendations,
  };
}
