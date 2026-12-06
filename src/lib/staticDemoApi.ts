import { FMS_MOVEMENT_MAP, FMS_MOVEMENTS } from '../data/fmsConfig';
import { ROOT_CAUSE_META, SFMA_PATTERN_MAP, SFMA_TOP_TIER_PATTERNS, SIDE_LABELS_ZH } from '../data/sfmaConfig';
import type {
  AssessmentDetail,
  AssessmentReport,
  BreakoutPathStep,
  Coach,
  FmsItemRecord,
  FmsMovementCode,
  Member,
  MemberVisualSummary,
  ReportRecommendation,
  SfmaBreakoutRecord,
  SfmaGrade,
  SfmaPatternCode,
  SfmaRootCause,
  SfmaSide,
  SfmaTopTierRecord,
} from '../types';

export const IS_STATIC_DEMO =
  import.meta.env.VITE_STATIC_DEMO === 'true' ||
  (typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io'));

const STORAGE_KEY = 'dongheng_static_demo_db_v1';
const DB_VERSION = 1;

interface StoredAssessmentRow {
  id: string;
  member_id: string;
  coach_id: string;
  assessment_type: 'FMS' | 'SFMA';
  status: 'IN_PROGRESS' | 'COMPLETED';
  triggered_by_assessment_id: string | null;
  total_score: number | null;
  has_pain_flag: boolean;
  asymmetry_count: number;
  overall_notes: string;
  suggested_patterns: SfmaPatternCode[];
  assessed_at: string;
  created_at: string;
}

interface StoredFmsItem extends FmsItemRecord {
  id: string;
  assessment_id: string;
}

interface StoredSfmaTopTierItem extends SfmaTopTierRecord {
  id: string;
  assessment_id: string;
}

interface StaticDemoDatabase {
  version: number;
  coach: Coach;
  members: Member[];
  assessments: StoredAssessmentRow[];
  fms_items: StoredFmsItem[];
  sfma_top_tier_items: StoredSfmaTopTierItem[];
  sfma_breakouts: SfmaBreakoutRecord[];
  reports: AssessmentReport[];
}

function genId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86400 * 1000).toISOString();
}

function sanitizeMediaUrls(rawUrls: unknown): string[] {
  if (!Array.isArray(rawUrls)) return [];
  return rawUrls.filter(
    (u): u is string =>
      typeof u === 'string' &&
      (/^\/uploads\/[A-Za-z0-9._-]+$/.test(u) ||
        /^data:image\/[a-z0-9.+-]+;base64,/i.test(u) ||
        /^blob:/i.test(u))
  );
}

function parseFmsScoreValue(val: unknown, fieldName: string): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isInteger(num) || num < 0 || num > 3) {
    throw new Error(`${fieldName} 必须为 0 到 3 的整数`);
  }
  return num;
}

function computeFmsItemOutcome(rawItem: Partial<FmsItemRecord> & { movement_code: FmsMovementCode }): StoredFmsItem {
  const meta = FMS_MOVEMENT_MAP[rawItem.movement_code];
  if (!meta) {
    throw new Error(`未知的 FMS 动作编码: ${rawItem.movement_code}`);
  }

  const clearing: 'NEGATIVE' | 'POSITIVE' | 'NA' = meta.hasClearing
    ? rawItem.clearing_test_result === 'POSITIVE' || rawItem.clearing_test_result === 'NEGATIVE'
      ? rawItem.clearing_test_result
      : 'NA'
    : 'NA';

  let leftScore: number | null = null;
  let rightScore: number | null = null;
  let finalScore: number | null = null;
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
    id: rawItem.id || genId(),
    assessment_id: rawItem.assessment_id || '',
    movement_code: rawItem.movement_code,
    left_score: leftScore,
    right_score: rightScore,
    final_score: finalScore,
    is_asymmetric: isAsymmetric,
    clearing_test_result: clearing,
    pain_location: hasPain ? String(rawItem.pain_location ?? '').trim() : '',
    media_urls: sanitizeMediaUrls(rawItem.media_urls),
    notes: String(rawItem.notes ?? '').trim(),
    nameZh: meta.titleZh,
  };
}

function summarizeFmsItems(items: FmsItemRecord[]) {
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

function mapFmsToSuggestedSfmaPatterns(movementCodes: FmsMovementCode[]): SfmaPatternCode[] {
  const suggested = new Set<SfmaPatternCode>();
  for (const code of movementCodes) {
    const meta = FMS_MOVEMENT_MAP[code];
    if (meta) {
      for (const pattern of meta.suggestedSfma) {
        suggested.add(pattern);
      }
    }
  }
  return Array.from(suggested);
}

function recomputeSfmaPainFlag(db: StaticDemoDatabase, assessmentId: string): boolean {
  const assessment = db.assessments.find((a) => a.id === assessmentId);
  if (!assessment) return false;
  const hasTopPain = db.sfma_top_tier_items.some(
    (i) => i.assessment_id === assessmentId && (i.grade === 'FP' || i.grade === 'DP')
  );
  const hasBreakoutPain = db.sfma_breakouts.some(
    (b) => b.assessment_id === assessmentId && b.root_cause === 'PAIN_REFERRAL'
  );
  assessment.has_pain_flag = hasTopPain || hasBreakoutPain;
  return assessment.has_pain_flag;
}

function validateAssessmentBeforeComplete(db: StaticDemoDatabase, assessment: StoredAssessmentRow) {
  if (assessment.assessment_type === 'FMS') {
    const items = db.fms_items.filter((i) => i.assessment_id === assessment.id);
    const scoredItems = items.filter((i) => i.final_score !== null);
    if (scoredItems.length === 0) {
      throw new Error('请至少完成 1 项 FMS 动作评分后再生成报告');
    }
    const missingClearing = scoredItems
      .filter((i) => FMS_MOVEMENT_MAP[i.movement_code]?.hasClearing && i.clearing_test_result === 'NA')
      .map((i) => FMS_MOVEMENT_MAP[i.movement_code]?.titleZh || i.movement_code);
    if (missingClearing.length > 0) {
      throw new Error(`尚有必做排除测试未确认：${missingClearing.join('、')}，请确认阴性或阳性后再完成`);
    }
    return;
  }

  const sfmaCount = db.sfma_top_tier_items.filter((i) => i.assessment_id === assessment.id).length;
  if (sfmaCount === 0) {
    throw new Error('请至少评估 1 项 SFMA 顶层模式后再完成报告');
  }
}

function generateReportForAssessment(
  db: StaticDemoDatabase,
  assessmentId: string,
  presetShareToken?: string
): AssessmentReport {
  const assessment = db.assessments.find((a) => a.id === assessmentId);
  if (!assessment) {
    throw new Error('评估记录不存在');
  }
  const member = db.members.find((m) => m.id === assessment.member_id);
  if (!member) {
    throw new Error('会员档案不存在');
  }

  const previousAssessment = db.assessments
    .filter(
      (a) =>
        a.member_id === assessment.member_id &&
        a.assessment_type === assessment.assessment_type &&
        a.status === 'COMPLETED' &&
        a.id !== assessment.id &&
        (a.assessed_at < assessment.assessed_at ||
          (a.assessed_at === assessment.assessed_at && a.created_at < assessment.created_at))
    )
    .sort((a, b) => {
      if (a.assessed_at !== b.assessed_at) return b.assessed_at.localeCompare(a.assessed_at);
      return b.created_at.localeCompare(a.created_at);
    })[0];

  const summary: AssessmentReport['summary'] = {
    assessmentId: assessment.id,
    assessmentType: assessment.assessment_type,
    assessedAt: assessment.assessed_at,
    member: {
      id: member.id,
      name: member.name,
      gender: member.gender,
      birthDate: member.birth_date,
      heightCm: member.height_cm,
      weightKg: member.weight_kg,
      fitnessGoal: member.fitness_goal,
      injuryHistory: member.injury_history,
    },
    coach: {
      displayName: db.coach.display_name,
      gymName: db.coach.gym_name,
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

  const recommendations: ReportRecommendation[] = [];

  if (assessment.assessment_type === 'FMS') {
    const items = db.fms_items
      .filter((i) => i.assessment_id === assessment.id)
      .sort((a, b) => (FMS_MOVEMENT_MAP[a.movement_code]?.order ?? 99) - (FMS_MOVEMENT_MAP[b.movement_code]?.order ?? 99))
      .map((row) => {
        const meta = FMS_MOVEMENT_MAP[row.movement_code];
        return {
          ...row,
          nameZh: meta?.titleZh ?? row.movement_code,
          bilateral: Boolean(meta?.bilateral),
          clearingName: meta?.clearingTitle ?? null,
        };
      });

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

    summary.linkedSfmaList = db.assessments
      .filter((a) => a.triggered_by_assessment_id === assessment.id)
      .sort((a, b) => b.assessed_at.localeCompare(a.assessed_at))
      .map((a) => ({ id: a.id, status: a.status, assessed_at: a.assessed_at }));

    if (previousAssessment) {
      const prevItems = db.fms_items.filter((i) => i.assessment_id === previousAssessment.id);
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
    const topTierItems = db.sfma_top_tier_items
      .filter((i) => i.assessment_id === assessment.id)
      .sort((a, b) => (SFMA_PATTERN_MAP[a.pattern_code]?.order ?? 99) - (SFMA_PATTERN_MAP[b.pattern_code]?.order ?? 99))
      .map((row) => ({
        ...row,
        nameZh: SFMA_PATTERN_MAP[row.pattern_code]?.titleZh ?? row.pattern_code,
        sideLabel: SIDE_LABELS_ZH[row.side] ?? row.side,
      }));

    const breakouts = db.sfma_breakouts
      .filter((b) => b.assessment_id === assessment.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((row) => ({
        ...row,
        patternNameZh: SFMA_PATTERN_MAP[row.pattern_code]?.titleZh ?? row.pattern_code,
        sideLabel: SIDE_LABELS_ZH[row.side] ?? row.side,
        rootCauseLabel: ROOT_CAUSE_META[row.root_cause]?.titleZh ?? row.root_cause,
      }));

    const counts: Record<SfmaGrade, number> = { FN: 0, FP: 0, DN: 0, DP: 0 };
    for (const item of topTierItems) {
      counts[item.grade] += 1;
    }

    const rootCauseCounts: Record<SfmaRootCause, number> = { JMD: 0, TED: 0, SMCD: 0, PAIN_REFERRAL: 0, FN: 0 };
    for (const b of breakouts) {
      rootCauseCounts[b.root_cause] += 1;
    }

    summary.sfma = {
      counts,
      topTierItems,
      breakouts,
      rootCauseCounts,
    };

    if (assessment.triggered_by_assessment_id) {
      const fms = db.assessments.find((a) => a.id === assessment.triggered_by_assessment_id);
      if (fms) {
        const fmsPain = db.fms_items
          .filter((i) => i.assessment_id === fms.id && (i.final_score === 0 || i.clearing_test_result === 'POSITIVE'))
          .map((i) => ({
            movement_code: i.movement_code,
            nameZh: FMS_MOVEMENT_MAP[i.movement_code]?.titleZh ?? i.movement_code,
            pain_location: i.pain_location,
            clearing_test_result: i.clearing_test_result,
          }));
        summary.linkedFms = {
          id: fms.id,
          total_score: fms.total_score,
          assessed_at: fms.assessed_at,
          painItems: fmsPain,
        };
      }
    }

    if (previousAssessment) {
      const prevTop = db.sfma_top_tier_items.filter((i) => i.assessment_id === previousAssessment.id);
      const prevMap = new Map(prevTop.map((r) => [`${r.pattern_code}:${r.side}`, r.grade]));
      const previousCounts: Record<SfmaGrade, number> = { FN: 0, FP: 0, DN: 0, DP: 0 };
      const currentOverlapCounts: Record<SfmaGrade, number> = { FN: 0, FP: 0, DN: 0, DP: 0 };
      let comparedSlotCount = 0;

      for (const item of topTierItems) {
        const prevGrade = prevMap.get(`${item.pattern_code}:${item.side}`);
        if (prevGrade) {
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

  const existingIdx = db.reports.findIndex((r) => r.assessment_id === assessmentId);
  const existing = existingIdx >= 0 ? db.reports[existingIdx] : null;
  const report: AssessmentReport = {
    id: existing?.id ?? genId(),
    assessment_id: assessmentId,
    share_token: existing?.share_token ?? presetShareToken ?? genId().replace(/-/g, '').slice(0, 12),
    created_at: new Date().toISOString(),
    summary,
    recommendations,
  };

  if (existingIdx >= 0) {
    db.reports[existingIdx] = report;
  } else {
    db.reports.push(report);
  }
  return report;
}

function getFullAssessment(db: StaticDemoDatabase, assessmentId: string): AssessmentDetail | null {
  const assessment = db.assessments.find((a) => a.id === assessmentId);
  if (!assessment) return null;

  const member = db.members.find((m) => m.id === assessment.member_id);
  const fmsItems = db.fms_items
    .filter((i) => i.assessment_id === assessment.id)
    .sort((a, b) => (FMS_MOVEMENT_MAP[a.movement_code]?.order ?? 99) - (FMS_MOVEMENT_MAP[b.movement_code]?.order ?? 99))
    .map((item) => ({
      ...item,
      nameZh: FMS_MOVEMENT_MAP[item.movement_code]?.titleZh ?? item.movement_code,
    }));

  const sfmaTopTierItems = db.sfma_top_tier_items
    .filter((i) => i.assessment_id === assessment.id)
    .sort((a, b) => (SFMA_PATTERN_MAP[a.pattern_code]?.order ?? 99) - (SFMA_PATTERN_MAP[b.pattern_code]?.order ?? 99))
    .map((item) => ({
      ...item,
      nameZh: SFMA_PATTERN_MAP[item.pattern_code]?.titleZh ?? item.pattern_code,
      sideLabel: SIDE_LABELS_ZH[item.side] ?? item.side,
    }));

  const sfmaBreakouts = db.sfma_breakouts
    .filter((b) => b.assessment_id === assessment.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((row) => ({
      ...row,
      patternNameZh: SFMA_PATTERN_MAP[row.pattern_code]?.titleZh ?? row.pattern_code,
      sideLabel: SIDE_LABELS_ZH[row.side] ?? row.side,
      rootCauseLabel: ROOT_CAUSE_META[row.root_cause]?.titleZh ?? row.root_cause,
    }));

  let triggeredByAssessment: AssessmentDetail['triggered_by_assessment'] = null;
  if (assessment.triggered_by_assessment_id) {
    const src = db.assessments.find((a) => a.id === assessment.triggered_by_assessment_id);
    if (src) {
      const srcPainItems = db.fms_items
        .filter((i) => i.assessment_id === src.id && (i.final_score === 0 || i.clearing_test_result === 'POSITIVE'))
        .map((r) => ({
          movement_code: r.movement_code,
          nameZh: FMS_MOVEMENT_MAP[r.movement_code]?.titleZh ?? r.movement_code,
          pain_location: r.pain_location,
          clearing_test_result: r.clearing_test_result,
          final_score: r.final_score,
        }));
      triggeredByAssessment = {
        id: src.id,
        assessment_type: src.assessment_type,
        total_score: src.total_score,
        has_pain_flag: src.has_pain_flag,
        assessed_at: src.assessed_at,
        painItems: srcPainItems,
      };
    }
  }

  const linkedSfmaList = db.assessments
    .filter((a) => a.triggered_by_assessment_id === assessment.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((r) => ({ id: r.id, status: r.status, has_pain_flag: r.has_pain_flag, assessed_at: r.assessed_at }));

  const reportRow = db.reports.find((r) => r.assessment_id === assessment.id);
  const suggestedFromRows = sfmaTopTierItems.filter((i) => i.suggested_from_fms).map((i) => i.pattern_code);
  const suggestedPatterns = Array.from(new Set([...assessment.suggested_patterns, ...suggestedFromRows]));

  return {
    id: assessment.id,
    member_id: assessment.member_id,
    coach_id: assessment.coach_id,
    assessment_type: assessment.assessment_type,
    status: assessment.status,
    triggered_by_assessment_id: assessment.triggered_by_assessment_id,
    total_score: assessment.total_score,
    has_pain_flag: assessment.has_pain_flag,
    asymmetry_count: assessment.asymmetry_count,
    overall_notes: assessment.overall_notes,
    suggested_patterns: suggestedPatterns,
    assessed_at: assessment.assessed_at,
    created_at: assessment.created_at,
    share_token: reportRow?.share_token ?? null,
    report_id: reportRow?.id ?? null,
    member,
    fms_items: fmsItems,
    sfma_top_tier_items: sfmaTopTierItems,
    sfma_breakouts: sfmaBreakouts,
    triggered_by_assessment: triggeredByAssessment,
    linked_sfma_list: linkedSfmaList,
    report: reportRow ? { id: reportRow.id, share_token: reportRow.share_token, created_at: reportRow.created_at } : null,
  };
}

function createSeedDatabase(): StaticDemoDatabase {
  const coachId = 'coach-demo-001';
  const now = new Date().toISOString();

  const coach: Coach = {
    id: coachId,
    username: 'coach',
    display_name: '陈教练',
    gym_name: '动衡体能康复工作室',
  };

  const members: Member[] = [
    {
      id: 'member-lin-001',
      coach_id: coachId,
      name: '林致远',
      gender: '男',
      birth_date: '1997-04-12',
      phone: '13800138011',
      height_cm: 178,
      weight_kg: 76,
      fitness_goal: '增肌塑形与深蹲力量提升',
      injury_history: ['久坐下背紧绷', '踝背屈偏紧'],
      created_at: daysAgoIso(35),
      updated_at: now,
    },
    {
      id: 'member-su-002',
      coach_id: coachId,
      name: '苏婉清',
      gender: '女',
      birth_date: '1994-08-23',
      phone: '13900139022',
      height_cm: 164,
      weight_kg: 55,
      fitness_goal: '减脂塑形与肩颈体态改善',
      injury_history: ['右肩上举偶发酸痛', '长期伏案颈肩紧张'],
      created_at: daysAgoIso(7),
      updated_at: now,
    },
    {
      id: 'member-zhang-003',
      coach_id: coachId,
      name: '张浩然',
      gender: '男',
      birth_date: '1991-11-05',
      phone: '13700137033',
      height_cm: 175,
      weight_kg: 72,
      fitness_goal: '半程马拉松备赛与膝关节伤病预防',
      injury_history: ['左膝跑后偶有轻微弹响'],
      created_at: daysAgoIso(1),
      updated_at: now,
    },
  ];

  const db: StaticDemoDatabase = {
    version: DB_VERSION,
    coach,
    members,
    assessments: [],
    fms_items: [],
    sfma_top_tier_items: [],
    sfma_breakouts: [],
    reports: [],
  };

  const addFmsSeed = (
    assessmentId: string,
    memberId: string,
    assessedAt: string,
    rawItems: Array<Partial<FmsItemRecord> & { movement_code: FmsMovementCode }>,
    overallNotes: string,
    shareToken: string
  ) => {
    const computed = rawItems.map((r) => computeFmsItemOutcome({ ...r, assessment_id: assessmentId }));
    const summary = summarizeFmsItems(computed);
    db.assessments.push({
      id: assessmentId,
      member_id: memberId,
      coach_id: coachId,
      assessment_type: 'FMS',
      status: 'COMPLETED',
      triggered_by_assessment_id: null,
      total_score: summary.totalScore,
      has_pain_flag: summary.hasPainFlag,
      asymmetry_count: summary.asymmetryCount,
      overall_notes: overallNotes,
      suggested_patterns: [],
      assessed_at: assessedAt,
      created_at: assessedAt,
    });
    db.fms_items.push(...computed);
    generateReportForAssessment(db, assessmentId, shareToken);
  };

  addFmsSeed(
    'assess-lin-fms-1',
    'member-lin-001',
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
    '初次筛查整体基础尚可，重点突破踝背屈、左侧髋后链与右侧弓箭步单侧稳定性。',
    'demo-lin-fms-1'
  );

  addFmsSeed(
    'assess-lin-fms-2',
    'member-lin-001',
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
    '4 周纠正训练后复测，总分由 13 分提升至 16 分，可逐步引入中大重量深蹲与硬拉。',
    'demo-lin-fms-2'
  );

  const suFmsId = 'assess-su-fms-1';
  addFmsSeed(
    suFmsId,
    'member-su-002',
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
      {
        movement_code: 'TRUNK_STABILITY_PUSHUP',
        final_score: 1,
        clearing_test_result: 'NEGATIVE',
        notes: '推起时肩胛控制不足，暂停上肢推举',
      },
      { movement_code: 'ROTARY_STABILITY', left_score: 2, right_score: 2, clearing_test_result: 'NEGATIVE', notes: '' },
    ],
    '肩部灵活性测试触发右肩疼痛阳性预警，完测后选择将“肩部灵活性”及“俯卧撑关联上肢/胸椎模式”转入 SFMA 进一步拆解。',
    'demo-su-fms-1'
  );

  const suSfmaId = 'assess-su-sfma-1';
  db.assessments.push({
    id: suSfmaId,
    member_id: 'member-su-002',
    coach_id: coachId,
    assessment_type: 'SFMA',
    status: 'COMPLETED',
    triggered_by_assessment_id: suFmsId,
    total_score: null,
    has_pain_flag: true,
    asymmetry_count: 0,
    overall_notes: '由 FMS 完测汇总转入，重点拆解右肩内旋疼痛与胸椎伸展受限。',
    suggested_patterns: ['UE_PATTERN_1', 'UE_PATTERN_2', 'MS_EXTENSION'],
    assessed_at: daysAgoIso(2),
    created_at: daysAgoIso(2),
  });

  const suTopTierSeeds: Array<{
    pattern_code: SfmaPatternCode;
    side: SfmaSide;
    grade: SfmaGrade;
    pain_location: string;
    needs_breakout: boolean;
    suggested_from_fms: boolean;
    notes: string;
  }> = [
    { pattern_code: 'CERVICAL_FLEXION', side: 'BILATERAL', grade: 'FN', pain_location: '', needs_breakout: false, suggested_from_fms: false, notes: '' },
    { pattern_code: 'CERVICAL_EXTENSION', side: 'BILATERAL', grade: 'FN', pain_location: '', needs_breakout: false, suggested_from_fms: false, notes: '' },
    { pattern_code: 'CERVICAL_ROTATION', side: 'LEFT', grade: 'FN', pain_location: '', needs_breakout: false, suggested_from_fms: false, notes: '' },
    { pattern_code: 'CERVICAL_ROTATION', side: 'RIGHT', grade: 'DN', pain_location: '', needs_breakout: true, suggested_from_fms: false, notes: '右侧末段轻度受限' },
    { pattern_code: 'UE_PATTERN_1', side: 'LEFT', grade: 'FN', pain_location: '', needs_breakout: false, suggested_from_fms: true, notes: '' },
    { pattern_code: 'UE_PATTERN_1', side: 'RIGHT', grade: 'DP', pain_location: '右肩前侧', needs_breakout: true, suggested_from_fms: true, notes: '关联 FMS 肩部灵活性阳性' },
    { pattern_code: 'UE_PATTERN_2', side: 'LEFT', grade: 'FN', pain_location: '', needs_breakout: false, suggested_from_fms: true, notes: '' },
    { pattern_code: 'UE_PATTERN_2', side: 'RIGHT', grade: 'FN', pain_location: '', needs_breakout: false, suggested_from_fms: true, notes: '' },
    { pattern_code: 'MS_FLEXION', side: 'BILATERAL', grade: 'FN', pain_location: '', needs_breakout: false, suggested_from_fms: false, notes: '' },
    { pattern_code: 'MS_EXTENSION', side: 'BILATERAL', grade: 'DN', pain_location: '', needs_breakout: true, suggested_from_fms: true, notes: '胸椎段扩展不足' },
    { pattern_code: 'MS_ROTATION', side: 'LEFT', grade: 'FN', pain_location: '', needs_breakout: false, suggested_from_fms: false, notes: '' },
    { pattern_code: 'MS_ROTATION', side: 'RIGHT', grade: 'FN', pain_location: '', needs_breakout: false, suggested_from_fms: false, notes: '' },
    { pattern_code: 'SINGLE_LEG_STANCE', side: 'LEFT', grade: 'FN', pain_location: '', needs_breakout: false, suggested_from_fms: false, notes: '' },
    { pattern_code: 'SINGLE_LEG_STANCE', side: 'RIGHT', grade: 'FN', pain_location: '', needs_breakout: false, suggested_from_fms: false, notes: '' },
    { pattern_code: 'OVERHEAD_DEEP_SQUAT', side: 'BILATERAL', grade: 'DN', pain_location: '', needs_breakout: true, suggested_from_fms: false, notes: '举臂略前倾' },
  ];

  const topIds = new Map<string, string>();
  for (const seed of suTopTierSeeds) {
    const id = genId();
    topIds.set(`${seed.pattern_code}:${seed.side}`, id);
    db.sfma_top_tier_items.push({
      id,
      assessment_id: suSfmaId,
      pattern_code: seed.pattern_code,
      side: seed.side,
      grade: seed.grade,
      pain_location: seed.pain_location,
      needs_breakout: seed.needs_breakout,
      suggested_from_fms: seed.suggested_from_fms,
      media_urls: [],
      notes: seed.notes,
      nameZh: SFMA_PATTERN_MAP[seed.pattern_code]?.titleZh ?? seed.pattern_code,
      sideLabel: SIDE_LABELS_ZH[seed.side] ?? seed.side,
    });
  }

  db.sfma_breakouts.push(
    {
      id: genId(),
      assessment_id: suSfmaId,
      top_tier_item_id: topIds.get('MS_EXTENSION:BILATERAL') ?? null,
      pattern_code: 'MS_EXTENSION',
      side: 'BILATERAL',
      decision_path: [
        { question: '仰卧被动双肩屈曲（贴床过头）是否达到 170° 以上？', answer: '是（达标且无痛）' },
        { question: '单侧肘支撑俯卧位脊柱后伸（非承重主动）是否均匀流畅？', answer: '受限（胸椎僵直）' },
        { question: '俯卧被动胸部抬起 / 胸椎伸展推压测试是否仍受限？', answer: '是（被动依旧受限）' },
      ],
      root_cause: 'JMD',
      target_region: '胸椎中上段伸展活动度受限',
      notes: '非承重主动与被动均受限，确认胸椎关节活动度受限，后续优先胸椎泡沫轴伸展与呼吸松动。',
      created_at: daysAgoIso(2),
      patternNameZh: SFMA_PATTERN_MAP.MS_EXTENSION.titleZh,
      sideLabel: SIDE_LABELS_ZH.BILATERAL,
      rootCauseLabel: ROOT_CAUSE_META.JMD.titleZh,
    },
    {
      id: genId(),
      assessment_id: suSfmaId,
      top_tier_item_id: topIds.get('UE_PATTERN_1:RIGHT') ?? null,
      pattern_code: 'UE_PATTERN_1',
      side: 'RIGHT',
      decision_path: [
        { question: '仰卧位非承重主动肩内旋 + 伸展是否无痛达到 60° 以上？', answer: '仍诱发右肩前侧疼痛' },
        { question: '仰卧位被动肩关节内旋（90°外展位）是否依然伴随疼痛？', answer: '是（被动诱发疼痛）' },
      ],
      root_cause: 'PAIN_REFERRAL',
      target_region: '右肩前侧关节囊及肩袖（建议暂停过头推举并物理治疗筛查）',
      notes: '主被动内旋均伴随疼痛，暂不做大负荷上肢训练。',
      created_at: daysAgoIso(2),
      patternNameZh: SFMA_PATTERN_MAP.UE_PATTERN_1.titleZh,
      sideLabel: SIDE_LABELS_ZH.RIGHT,
      rootCauseLabel: ROOT_CAUSE_META.PAIN_REFERRAL.titleZh,
    }
  );

  generateReportForAssessment(db, suSfmaId, 'demo-su-sfma-1');
  return db;
}

function loadDb(): StaticDemoDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StaticDemoDatabase;
      if (parsed && parsed.version === DB_VERSION && Array.isArray(parsed.members)) {
        return parsed;
      }
    }
  } catch {
    // Re-seed below when localStorage is corrupt
  }
  const seed = createSeedDatabase();
  saveDb(seed);
  return seed;
}

function saveDb(db: StaticDemoDatabase) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    throw new Error('浏览器本地存储空间已满，可点击侧边栏或「我的」中的「重置演示数据」清理空间。');
  }
}

export function resetStaticDemoData() {
  localStorage.removeItem(STORAGE_KEY);
  const seed = createSeedDatabase();
  saveDb(seed);
}

function parseOptionalMetric(val: unknown, label: string): number | null {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0 || num >= 500) {
    throw new Error(`${label} 必须为合理的正数`);
  }
  return num;
}

export const staticDemoApi = {
  login: async (username: string, password: string) => {
    const db = loadDb();
    if (username.trim() !== db.coach.username || password !== '123456') {
      throw new Error('用户名或密码错误（演示账号：coach / 123456）');
    }
    return { token: `static-demo-${db.coach.id}`, coach: db.coach };
  },

  me: async () => {
    const db = loadDb();
    return { coach: db.coach };
  },

  dashboard: async () => {
    const db = loadDb();
    const coachAssessments = db.assessments.filter((a) => a.coach_id === db.coach.id);
    const memberMap = new Map(db.members.map((m) => [m.id, m]));
    const nowDate = new Date();
    const monthPrefix = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;

    const recentAssessments = [...coachAssessments]
      .sort((a, b) => {
        if (a.assessed_at !== b.assessed_at) return b.assessed_at.localeCompare(a.assessed_at);
        return b.created_at.localeCompare(a.created_at);
      })
      .slice(0, 8)
      .map((a) => {
        const m = memberMap.get(a.member_id);
        return {
          ...(getFullAssessment(db, a.id) as AssessmentDetail),
          member_name: m?.name || '未知会员',
          member_gender: m?.gender || '男',
        };
      });

    return {
      kpis: {
        memberCount: db.members.filter((m) => m.coach_id === db.coach.id).length,
        assessmentCount: coachAssessments.length,
        completedCount: coachAssessments.filter((a) => a.status === 'COMPLETED').length,
        painAlertMembers: new Set(coachAssessments.filter((a) => a.has_pain_flag).map((a) => a.member_id)).size,
        monthRetests: coachAssessments.filter((a) => a.assessed_at.slice(0, 7) === monthPrefix).length,
      },
      recentAssessments,
    };
  },

  listMembers: async (q = '') => {
    const db = loadDb();
    const search = q.trim().toLowerCase();
    const members = [...db.members]
      .filter((m) => m.coach_id === db.coach.id)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((m) => {
        const memberAssessments = db.assessments.filter((a) => a.member_id === m.id);
        const latestFmsRow = memberAssessments
          .filter((a) => a.assessment_type === 'FMS')
          .sort((a, b) => b.assessed_at.localeCompare(a.assessed_at) || b.created_at.localeCompare(a.created_at))[0];
        const latestSfmaRow = memberAssessments
          .filter((a) => a.assessment_type === 'SFMA')
          .sort((a, b) => b.assessed_at.localeCompare(a.assessed_at) || b.created_at.localeCompare(a.created_at))[0];

        return {
          ...m,
          assessment_count: memberAssessments.length,
          latest_fms: latestFmsRow
            ? {
                id: latestFmsRow.id,
                total_score: latestFmsRow.total_score,
                has_pain_flag: latestFmsRow.has_pain_flag,
                asymmetry_count: latestFmsRow.asymmetry_count,
                assessed_at: latestFmsRow.assessed_at,
                status: latestFmsRow.status,
              }
            : null,
          latest_sfma: latestSfmaRow
            ? {
                id: latestSfmaRow.id,
                has_pain_flag: latestSfmaRow.has_pain_flag,
                assessed_at: latestSfmaRow.assessed_at,
                status: latestSfmaRow.status,
              }
            : null,
        };
      })
      .filter((m) => {
        if (!search) return true;
        return (
          m.name.toLowerCase().includes(search) ||
          (m.phone || '').includes(search) ||
          (m.fitness_goal || '').toLowerCase().includes(search)
        );
      });

    return { members };
  },

  createMember: async (payload: {
    name: string;
    gender: '男' | '女' | '其他';
    birth_date?: string;
    phone?: string;
    height_cm?: number | null;
    weight_kg?: number | null;
    fitness_goal?: string;
    injury_history?: string[];
  }) => {
    const db = loadDb();
    const name = String(payload.name ?? '').trim();
    if (!name) {
      throw new Error('请输入会员姓名');
    }
    const now = new Date().toISOString();
    const member: Member = {
      id: genId(),
      coach_id: db.coach.id,
      name,
      gender: ['男', '女', '其他'].includes(payload.gender) ? payload.gender : '男',
      birth_date: payload.birth_date || null,
      phone: payload.phone ? String(payload.phone).trim() : null,
      height_cm: parseOptionalMetric(payload.height_cm, '身高'),
      weight_kg: parseOptionalMetric(payload.weight_kg, '体重'),
      fitness_goal: String(payload.fitness_goal ?? '').trim(),
      injury_history: Array.isArray(payload.injury_history) ? payload.injury_history : [],
      created_at: now,
      updated_at: now,
    };
    db.members.push(member);
    saveDb(db);
    return { member };
  },

  getMember: async (id: string) => {
    const db = loadDb();
    const member = db.members.find((m) => m.id === id && m.coach_id === db.coach.id);
    if (!member) {
      throw new Error('会员档案不存在');
    }
    const assessments = db.assessments
      .filter((a) => a.member_id === id)
      .sort((a, b) => b.assessed_at.localeCompare(a.assessed_at) || b.created_at.localeCompare(a.created_at))
      .map((a) => getFullAssessment(db, a.id) as AssessmentDetail);

    const fmsHistory = db.assessments
      .filter((a) => a.member_id === id && a.assessment_type === 'FMS' && a.status === 'COMPLETED')
      .sort((a, b) => a.assessed_at.localeCompare(b.assessed_at) || a.created_at.localeCompare(b.created_at))
      .map((a) => ({
        id: a.id,
        total_score: a.total_score,
        asymmetry_count: a.asymmetry_count,
        has_pain_flag: a.has_pain_flag,
        assessed_at: a.assessed_at,
      }));

    return { member, assessments, fmsHistory };
  },

  updateMember: async (id: string, payload: Partial<Member>) => {
    const db = loadDb();
    const existing = db.members.find((m) => m.id === id && m.coach_id === db.coach.id);
    if (!existing) {
      throw new Error('会员档案不存在');
    }
    const updated: Member = {
      ...existing,
      name: payload.name !== undefined ? String(payload.name).trim() || existing.name : existing.name,
      gender: payload.gender && ['男', '女', '其他'].includes(payload.gender) ? payload.gender : existing.gender,
      birth_date: payload.birth_date !== undefined ? payload.birth_date || null : existing.birth_date,
      phone: payload.phone !== undefined ? (payload.phone ? String(payload.phone).trim() : null) : existing.phone,
      height_cm:
        payload.height_cm !== undefined ? parseOptionalMetric(payload.height_cm, '身高') : existing.height_cm,
      weight_kg:
        payload.weight_kg !== undefined ? parseOptionalMetric(payload.weight_kg, '体重') : existing.weight_kg,
      fitness_goal:
        payload.fitness_goal !== undefined ? String(payload.fitness_goal).trim() : existing.fitness_goal,
      injury_history: Array.isArray(payload.injury_history) ? payload.injury_history : existing.injury_history,
      updated_at: new Date().toISOString(),
    };
    db.members = db.members.map((m) => (m.id === id ? updated : m));
    saveDb(db);
    return { member: updated };
  },

  getMemberVisualSummary: async (id: string): Promise<MemberVisualSummary> => {
    const db = loadDb();
    const member = db.members.find((m) => m.id === id && m.coach_id === db.coach.id);
    if (!member) {
      throw new Error('会员档案不存在');
    }

    const fmsList = db.assessments
      .filter((a) => a.member_id === id && a.assessment_type === 'FMS')
      .sort((a, b) => {
        const rankA = a.status === 'COMPLETED' ? 0 : 1;
        const rankB = b.status === 'COMPLETED' ? 0 : 1;
        if (rankA !== rankB) return rankA - rankB;
        return b.assessed_at.localeCompare(a.assessed_at) || b.created_at.localeCompare(a.created_at);
      });

    const latestFmsRow = fmsList[0] || null;
    const prevFmsRow = fmsList[1] && fmsList[1].status === 'COMPLETED' ? fmsList[1] : null;

    const loadFmsItems = (assessId?: string) => {
      if (!assessId) return [];
      return db.fms_items
        .filter((i) => i.assessment_id === assessId)
        .sort((a, b) => (FMS_MOVEMENT_MAP[a.movement_code]?.order ?? 99) - (FMS_MOVEMENT_MAP[b.movement_code]?.order ?? 99))
        .map((item) => ({
          ...item,
          nameZh: FMS_MOVEMENT_MAP[item.movement_code]?.titleZh ?? item.movement_code,
        }));
    };

    const latestSfmaRow = db.assessments
      .filter((a) => a.member_id === id && a.assessment_type === 'SFMA')
      .sort((a, b) => {
        const rankA = a.status === 'COMPLETED' ? 0 : 1;
        const rankB = b.status === 'COMPLETED' ? 0 : 1;
        if (rankA !== rankB) return rankA - rankB;
        return b.assessed_at.localeCompare(a.assessed_at) || b.created_at.localeCompare(a.created_at);
      })[0];

    const sfmaBreakouts = latestSfmaRow
      ? db.sfma_breakouts
          .filter((b) => b.assessment_id === latestSfmaRow.id)
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map((row) => ({
            ...row,
            patternNameZh: SFMA_PATTERN_MAP[row.pattern_code]?.titleZh ?? row.pattern_code,
            sideLabel: SIDE_LABELS_ZH[row.side] ?? row.side,
            rootCauseLabel: ROOT_CAUSE_META[row.root_cause]?.titleZh ?? row.root_cause,
          }))
      : [];

    const sfmaTopTierPain = latestSfmaRow
      ? db.sfma_top_tier_items
          .filter((i) => i.assessment_id === latestSfmaRow.id && (i.grade === 'FP' || i.grade === 'DP' || i.grade === 'DN'))
          .map((item) => ({
            ...item,
            nameZh: SFMA_PATTERN_MAP[item.pattern_code]?.titleZh ?? item.pattern_code,
            sideLabel: SIDE_LABELS_ZH[item.side] ?? item.side,
          }))
      : [];

    return {
      member,
      latestFms: latestFmsRow
        ? {
            id: latestFmsRow.id,
            total_score: latestFmsRow.total_score,
            has_pain_flag: latestFmsRow.has_pain_flag,
            asymmetry_count: latestFmsRow.asymmetry_count,
            assessed_at: latestFmsRow.assessed_at,
            status: latestFmsRow.status,
          }
        : null,
      previousFms: prevFmsRow
        ? {
            id: prevFmsRow.id,
            total_score: prevFmsRow.total_score,
            has_pain_flag: prevFmsRow.has_pain_flag,
            asymmetry_count: prevFmsRow.asymmetry_count,
            assessed_at: prevFmsRow.assessed_at,
            status: prevFmsRow.status,
          }
        : null,
      latestFmsItems: loadFmsItems(latestFmsRow?.id),
      previousFmsItems: loadFmsItems(prevFmsRow?.id),
      latestSfma: latestSfmaRow
        ? {
            id: latestSfmaRow.id,
            has_pain_flag: latestSfmaRow.has_pain_flag,
            assessed_at: latestSfmaRow.assessed_at,
            status: latestSfmaRow.status,
          }
        : null,
      sfmaBreakouts,
      sfmaTopTierPain,
    };
  },

  listGuides: async () => {
    const guides = [
      ...FMS_MOVEMENTS.map((m) => ({
        code: m.code,
        module: 'FMS' as const,
        title_zh: m.titleZh,
        subtitle_zh: m.subtitleZh,
        svg_key: m.code,
        scoring_criteria: {
          '3': m.rubric[3],
          '2': m.rubric[2],
          '1': m.rubric[1],
          '0': m.rubric[0],
        },
        cue_points: m.cues.join(' '),
        clearing_test_name: m.clearingTitle ?? null,
      })),
      ...SFMA_TOP_TIER_PATTERNS.map((p) => ({
        code: p.code,
        module: 'SFMA' as const,
        title_zh: p.titleZh,
        subtitle_zh: p.subtitleZh,
        svg_key: p.code,
        scoring_criteria: {
          FN: p.fnCriteria,
          FP: '能够达标，但伴随疼痛。',
          DN: p.dnHint,
          DP: '动作受限且伴随疼痛。',
        },
        cue_points: p.cues.join(' '),
        clearing_test_name: null,
      })),
    ];
    return { guides };
  },

  createFms: async (memberId: string) => {
    const db = loadDb();
    const member = db.members.find((m) => m.id === memberId && m.coach_id === db.coach.id);
    if (!member) {
      throw new Error('找不到对应会员档案');
    }
    const id = genId();
    const now = new Date().toISOString();
    db.assessments.push({
      id,
      member_id: member.id,
      coach_id: db.coach.id,
      assessment_type: 'FMS',
      status: 'IN_PROGRESS',
      triggered_by_assessment_id: null,
      total_score: null,
      has_pain_flag: false,
      asymmetry_count: 0,
      overall_notes: '',
      suggested_patterns: [],
      assessed_at: now,
      created_at: now,
    });
    saveDb(db);
    return { assessment: getFullAssessment(db, id) as AssessmentDetail };
  },

  createSfma: async (memberId: string, triggeredByAssessmentId?: string) => {
    const db = loadDb();
    const member = db.members.find((m) => m.id === memberId && m.coach_id === db.coach.id);
    if (!member) {
      throw new Error('找不到对应会员档案');
    }
    let triggeredId: string | null = null;
    if (triggeredByAssessmentId) {
      const src = db.assessments.find(
        (a) => a.id === triggeredByAssessmentId && a.member_id === member.id && a.coach_id === db.coach.id
      );
      if (!src) {
        throw new Error('关联来源评估记录无效');
      }
      triggeredId = src.id;
    }
    const id = genId();
    const now = new Date().toISOString();
    db.assessments.push({
      id,
      member_id: member.id,
      coach_id: db.coach.id,
      assessment_type: 'SFMA',
      status: 'IN_PROGRESS',
      triggered_by_assessment_id: triggeredId,
      total_score: null,
      has_pain_flag: false,
      asymmetry_count: 0,
      overall_notes: '',
      suggested_patterns: [],
      assessed_at: now,
      created_at: now,
    });
    saveDb(db);
    return { assessment: getFullAssessment(db, id) as AssessmentDetail };
  },

  getAssessment: async (id: string) => {
    const db = loadDb();
    const assessment = getFullAssessment(db, id);
    if (!assessment || assessment.coach_id !== db.coach.id) {
      throw new Error('评估记录不存在');
    }
    return { assessment };
  },

  saveFmsItems: async (
    assessmentId: string,
    payload: { items: unknown[]; overall_notes?: string; mark_completed?: boolean }
  ) => {
    const db = loadDb();
    const existing = db.assessments.find(
      (a) => a.id === assessmentId && a.coach_id === db.coach.id && a.assessment_type === 'FMS'
    );
    if (!existing) {
      throw new Error('FMS 评估记录不存在');
    }
    const rawItems = Array.isArray(payload.items) ? (payload.items as Array<Partial<FmsItemRecord> & { movement_code: FmsMovementCode }>) : [];
    const computedItems = rawItems.map((raw) => computeFmsItemOutcome({ ...raw, assessment_id: assessmentId }));

    for (const out of computedItems) {
      const idx = db.fms_items.findIndex(
        (i) => i.assessment_id === assessmentId && i.movement_code === out.movement_code
      );
      if (idx >= 0) {
        db.fms_items[idx] = { ...out, id: db.fms_items[idx].id };
      } else {
        db.fms_items.push(out);
      }
    }

    const allSaved = db.fms_items.filter((i) => i.assessment_id === assessmentId);
    const summary = summarizeFmsItems(allSaved);
    const nextStatus = payload.mark_completed ? 'COMPLETED' : existing.status;

    if (nextStatus === 'COMPLETED') {
      validateAssessmentBeforeComplete(db, existing);
    }

    existing.total_score = summary.totalScore;
    existing.has_pain_flag = summary.hasPainFlag;
    existing.asymmetry_count = summary.asymmetryCount;
    if (payload.overall_notes !== undefined) {
      existing.overall_notes = String(payload.overall_notes);
    }
    existing.status = nextStatus;

    if (nextStatus === 'COMPLETED') {
      generateReportForAssessment(db, assessmentId);
    }

    saveDb(db);
    return { assessment: getFullAssessment(db, assessmentId) as AssessmentDetail };
  },

  transferFmsToSfma: async (assessmentId: string, movementCodes: FmsMovementCode[]) => {
    const db = loadDb();
    const fms = db.assessments.find(
      (a) => a.id === assessmentId && a.coach_id === db.coach.id && a.assessment_type === 'FMS'
    );
    if (!fms) {
      throw new Error('FMS 评估记录不存在');
    }
    const fmsItems = db.fms_items.filter((i) => i.assessment_id === assessmentId);
    let requestedCodes: FmsMovementCode[];
    if (Array.isArray(movementCodes) && movementCodes.length > 0) {
      for (const code of movementCodes) {
        if (!FMS_MOVEMENT_MAP[code]) {
          throw new Error(`未知的 FMS 动作编码: ${code}`);
        }
      }
      requestedCodes = movementCodes;
    } else {
      requestedCodes = fmsItems
        .filter((i) => i.final_score === 0 || i.clearing_test_result === 'POSITIVE')
        .map((i) => i.movement_code);
    }

    const selectedItems = fmsItems.filter((i) => requestedCodes.includes(i.movement_code));
    const suggestedPatterns = mapFmsToSuggestedSfmaPatterns(requestedCodes);

    const painDescriptions = selectedItems
      .map((i) => {
        const name = FMS_MOVEMENT_MAP[i.movement_code]?.titleZh ?? i.movement_code;
        return i.pain_location ? `${name}（${i.pain_location}）` : name;
      })
      .filter(Boolean);

    if (fms.status !== 'COMPLETED') {
      validateAssessmentBeforeComplete(db, fms);
      fms.status = 'COMPLETED';
    }

    const sfmaId = genId();
    const now = new Date().toISOString();
    const transferNote =
      painDescriptions.length > 0
        ? `由 FMS 评估转入，重点排查：${painDescriptions.join('、')}`
        : '由 FMS 评估转入进行 SFMA 深度筛查';

    db.assessments.push({
      id: sfmaId,
      member_id: fms.member_id,
      coach_id: db.coach.id,
      assessment_type: 'SFMA',
      status: 'IN_PROGRESS',
      triggered_by_assessment_id: assessmentId,
      total_score: null,
      has_pain_flag: selectedItems.some((i) => i.final_score === 0 || i.clearing_test_result === 'POSITIVE'),
      asymmetry_count: 0,
      overall_notes: transferNote,
      suggested_patterns: suggestedPatterns,
      assessed_at: now,
      created_at: now,
    });

    generateReportForAssessment(db, assessmentId);
    saveDb(db);

    return {
      sfma_assessment: getFullAssessment(db, sfmaId) as AssessmentDetail,
      suggested_patterns: suggestedPatterns,
    };
  },

  saveSfmaTopTier: async (assessmentId: string, payload: { items: unknown[]; overall_notes?: string }) => {
    const db = loadDb();
    const existing = db.assessments.find(
      (a) => a.id === assessmentId && a.coach_id === db.coach.id && a.assessment_type === 'SFMA'
    );
    if (!existing) {
      throw new Error('SFMA 评估记录不存在');
    }

    const rawItems = Array.isArray(payload.items) ? (payload.items as Array<Record<string, any>>) : [];
    for (const raw of rawItems) {
      const meta = SFMA_PATTERN_MAP[raw?.pattern_code as SfmaPatternCode];
      if (!meta) {
        throw new Error(`未知的 SFMA 模式编码: ${raw?.pattern_code}`);
      }
      const reqSide: SfmaSide = raw?.side ?? 'BILATERAL';
      if (!meta.sides.includes(reqSide)) {
        throw new Error(`SFMA 模式 ${meta.titleZh} 不支持侧别: ${reqSide}`);
      }
    }

    for (const raw of rawItems) {
      const patternCode = raw.pattern_code as SfmaPatternCode;
      const side: SfmaSide = ['BILATERAL', 'LEFT', 'RIGHT'].includes(raw.side) ? raw.side : 'BILATERAL';
      if (raw.grade === null || raw.grade === undefined || raw.grade === '' || raw.grade === 'UNASSESSED') {
        db.sfma_top_tier_items = db.sfma_top_tier_items.filter(
          (i) => !(i.assessment_id === assessmentId && i.pattern_code === patternCode && i.side === side)
        );
        db.sfma_breakouts = db.sfma_breakouts.filter(
          (b) => !(b.assessment_id === assessmentId && b.pattern_code === patternCode && b.side === side)
        );
        continue;
      }
      const grade: SfmaGrade = ['FN', 'FP', 'DN', 'DP'].includes(raw.grade) ? raw.grade : 'FN';
      const needsBreakout = grade === 'DN' || grade === 'DP';
      const hasPainGrade = grade === 'FP' || grade === 'DP';
      const nextRow: StoredSfmaTopTierItem = {
        id: genId(),
        assessment_id: assessmentId,
        pattern_code: patternCode,
        side,
        grade,
        pain_location: hasPainGrade ? String(raw.pain_location ?? '').trim() : '',
        needs_breakout: needsBreakout,
        suggested_from_fms: Boolean(raw.suggested_from_fms),
        media_urls: sanitizeMediaUrls(raw.media_urls),
        notes: String(raw.notes ?? '').trim(),
        nameZh: SFMA_PATTERN_MAP[patternCode]?.titleZh ?? patternCode,
        sideLabel: SIDE_LABELS_ZH[side] ?? side,
      };
      const idx = db.sfma_top_tier_items.findIndex(
        (i) => i.assessment_id === assessmentId && i.pattern_code === patternCode && i.side === side
      );
      if (idx >= 0) {
        db.sfma_top_tier_items[idx] = { ...nextRow, id: db.sfma_top_tier_items[idx].id };
      } else {
        db.sfma_top_tier_items.push(nextRow);
      }
      if (!needsBreakout) {
        db.sfma_breakouts = db.sfma_breakouts.filter(
          (b) => !(b.assessment_id === assessmentId && b.pattern_code === patternCode && b.side === side)
        );
      }
    }

    if (payload.overall_notes !== undefined) {
      existing.overall_notes = String(payload.overall_notes);
    }
    recomputeSfmaPainFlag(db, assessmentId);
    if (existing.status === 'COMPLETED') {
      generateReportForAssessment(db, assessmentId);
    }

    saveDb(db);
    return { assessment: getFullAssessment(db, assessmentId) as AssessmentDetail };
  },

  saveSfmaBreakout: async (
    assessmentId: string,
    payload: Omit<SfmaBreakoutRecord, 'id' | 'assessment_id' | 'created_at' | 'top_tier_item_id'>
  ) => {
    const db = loadDb();
    const existing = db.assessments.find(
      (a) => a.id === assessmentId && a.coach_id === db.coach.id && a.assessment_type === 'SFMA'
    );
    if (!existing) {
      throw new Error('SFMA 评估记录不存在');
    }
    const patternMeta = SFMA_PATTERN_MAP[payload.pattern_code];
    if (!patternMeta) {
      throw new Error(`未知的 SFMA 模式编码: ${payload.pattern_code}`);
    }
    const rootCause: SfmaRootCause = ['JMD', 'TED', 'SMCD', 'PAIN_REFERRAL', 'FN'].includes(payload.root_cause)
      ? payload.root_cause
      : 'SMCD';
    const side: SfmaSide = payload.side ?? 'BILATERAL';
    if (!patternMeta.sides.includes(side)) {
      throw new Error(`SFMA 模式 ${patternMeta.titleZh} 不支持侧别: ${side}`);
    }

    const topItem = db.sfma_top_tier_items.find(
      (i) => i.assessment_id === assessmentId && i.pattern_code === payload.pattern_code && i.side === side
    );

    db.sfma_breakouts = db.sfma_breakouts.filter(
      (b) => !(b.assessment_id === assessmentId && b.pattern_code === payload.pattern_code && b.side === side)
    );

    const record: SfmaBreakoutRecord = {
      id: genId(),
      assessment_id: assessmentId,
      top_tier_item_id: topItem?.id ?? null,
      pattern_code: payload.pattern_code,
      side,
      decision_path: Array.isArray(payload.decision_path) ? (payload.decision_path as BreakoutPathStep[]) : [],
      root_cause: rootCause,
      target_region: String(payload.target_region ?? '').trim(),
      notes: String(payload.notes ?? '').trim(),
      created_at: new Date().toISOString(),
      patternNameZh: patternMeta.titleZh,
      sideLabel: SIDE_LABELS_ZH[side] ?? side,
      rootCauseLabel: ROOT_CAUSE_META[rootCause]?.titleZh ?? rootCause,
    };
    db.sfma_breakouts.push(record);

    recomputeSfmaPainFlag(db, assessmentId);
    if (existing.status === 'COMPLETED') {
      generateReportForAssessment(db, assessmentId);
    }
    saveDb(db);
    return { assessment: getFullAssessment(db, assessmentId) as AssessmentDetail };
  },

  deleteSfmaBreakout: async (assessmentId: string, recordId: string) => {
    const db = loadDb();
    const existing = db.assessments.find((a) => a.id === assessmentId && a.coach_id === db.coach.id);
    if (!existing) {
      throw new Error('评估记录不存在');
    }
    db.sfma_breakouts = db.sfma_breakouts.filter((b) => !(b.id === recordId && b.assessment_id === assessmentId));
    recomputeSfmaPainFlag(db, assessmentId);
    if (existing.status === 'COMPLETED') {
      generateReportForAssessment(db, assessmentId);
    }
    saveDb(db);
    return { assessment: getFullAssessment(db, assessmentId) as AssessmentDetail };
  },

  completeAssessment: async (assessmentId: string, overallNotes?: string) => {
    const db = loadDb();
    const existing = db.assessments.find((a) => a.id === assessmentId && a.coach_id === db.coach.id);
    if (!existing) {
      throw new Error('评估记录不存在');
    }
    validateAssessmentBeforeComplete(db, existing);
    if (overallNotes !== undefined) {
      existing.overall_notes = String(overallNotes);
    }
    existing.status = 'COMPLETED';
    const report = generateReportForAssessment(db, assessmentId);
    saveDb(db);
    return { assessment: getFullAssessment(db, assessmentId) as AssessmentDetail, report };
  },

  getReport: async (assessmentId: string) => {
    const db = loadDb();
    const existing = db.assessments.find((a) => a.id === assessmentId && a.coach_id === db.coach.id);
    if (!existing) {
      throw new Error('评估记录不存在');
    }
    const existingReport = db.reports.find((r) => r.assessment_id === assessmentId);
    if (!existingReport || existing.status !== 'COMPLETED') {
      const generated = generateReportForAssessment(db, assessmentId);
      saveDb(db);
      return generated;
    }
    return existingReport;
  },

  getSharedReport: async (token: string) => {
    const db = loadDb();
    const report = db.reports.find((r) => r.share_token === token);
    if (!report) {
      throw new Error('分享链接无效或报告不存在');
    }
    return report;
  },

  uploadMedia: async (filename: string, mimeType: string, dataBase64: string) => {
    const cleanBase64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    if (!cleanBase64) {
      throw new Error('未收到文件内容');
    }

    if (mimeType.startsWith('video/')) {
      const bin = atob(cleanBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mimeType });
      const ext = mimeType.includes('webm') ? '.webm' : '.mp4';
      // Append fragment extension so client-side video detector matches without storing oversized video in localStorage
      return { url: `${URL.createObjectURL(blob)}#${filename}${ext}`, filename };
    }

    if (!mimeType.startsWith('image/')) {
      throw new Error('仅支持 PNG / JPG / GIF / WEBP 图片或 MP4 / WEBM 短视频');
    }

    if (cleanBase64.length > 2 * 1024 * 1024) {
      throw new Error('静态演示版图片请压缩至 1.5MB 以内（建议使用“现场拍照”自动压缩）');
    }

    const dataUrl = dataBase64.startsWith('data:') ? dataBase64 : `data:${mimeType};base64,${cleanBase64}`;
    return { url: dataUrl, filename };
  },
};
