export interface Coach {
  id: string;
  username: string;
  display_name: string;
  gym_name: string;
}

export interface Member {
  id: string;
  coach_id: string;
  name: string;
  gender: '男' | '女' | '其他';
  birth_date: string | null;
  phone: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  fitness_goal: string;
  injury_history: string[];
  created_at: string;
  updated_at: string;
  assessment_count?: number;
  latest_fms?: {
    id: string;
    total_score: number | null;
    has_pain_flag: boolean;
    asymmetry_count: number;
    assessed_at: string;
    status: string;
  } | null;
  latest_sfma?: {
    id: string;
    has_pain_flag: boolean;
    assessed_at: string;
    status: string;
  } | null;
}

export type FmsMovementCode =
  | 'DEEP_SQUAT'
  | 'HURDLE_STEP'
  | 'INLINE_LUNGE'
  | 'SHOULDER_MOBILITY'
  | 'ASLR'
  | 'TRUNK_STABILITY_PUSHUP'
  | 'ROTARY_STABILITY';

export type SfmaPatternCode =
  | 'CERVICAL_FLEXION'
  | 'CERVICAL_EXTENSION'
  | 'CERVICAL_ROTATION'
  | 'UE_PATTERN_1'
  | 'UE_PATTERN_2'
  | 'MS_FLEXION'
  | 'MS_EXTENSION'
  | 'MS_ROTATION'
  | 'SINGLE_LEG_STANCE'
  | 'OVERHEAD_DEEP_SQUAT';

export type SfmaGrade = 'FN' | 'FP' | 'DN' | 'DP';
export type SfmaSide = 'BILATERAL' | 'LEFT' | 'RIGHT';
export type SfmaRootCause = 'JMD' | 'TED' | 'SMCD' | 'PAIN_REFERRAL' | 'FN';

export interface FmsItemRecord {
  id?: string;
  assessment_id?: string;
  movement_code: FmsMovementCode;
  left_score: number | null;
  right_score: number | null;
  final_score: number | null;
  is_asymmetric: boolean;
  clearing_test_result: 'NEGATIVE' | 'POSITIVE' | 'NA';
  pain_location: string;
  media_urls: string[];
  notes: string;
  nameZh?: string;
}

export interface SfmaTopTierRecord {
  id?: string;
  assessment_id?: string;
  pattern_code: SfmaPatternCode;
  side: SfmaSide;
  grade: SfmaGrade;
  pain_location: string;
  needs_breakout: boolean;
  suggested_from_fms: boolean;
  media_urls: string[];
  notes: string;
  nameZh?: string;
  sideLabel?: string;
}

export interface BreakoutPathStep {
  question: string;
  answer: string;
  contextTag?: string;
}

export interface SfmaBreakoutRecord {
  id: string;
  assessment_id: string;
  top_tier_item_id: string | null;
  pattern_code: SfmaPatternCode;
  side: SfmaSide;
  decision_path: BreakoutPathStep[];
  root_cause: SfmaRootCause;
  target_region: string;
  notes: string;
  created_at: string;
  patternNameZh?: string;
  sideLabel?: string;
  rootCauseLabel?: string;
}

export interface AssessmentDetail {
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
  suggested_patterns?: SfmaPatternCode[];
  assessed_at: string;
  created_at: string;
  share_token?: string | null;
  report_id?: string | null;
  member?: Member;
  fms_items?: FmsItemRecord[];
  sfma_top_tier_items?: SfmaTopTierRecord[];
  sfma_breakouts?: SfmaBreakoutRecord[];
  triggered_by_assessment?: {
    id: string;
    assessment_type: string;
    total_score: number | null;
    has_pain_flag: boolean;
    assessed_at: string;
    painItems: Array<{
      movement_code: FmsMovementCode;
      nameZh: string;
      pain_location: string;
      clearing_test_result: string;
      final_score: number | null;
    }>;
  } | null;
  linked_sfma_list?: Array<{
    id: string;
    status: string;
    has_pain_flag: boolean;
    assessed_at: string;
  }>;
  report?: {
    id: string;
    share_token: string;
    created_at: string;
  } | null;
}

export interface MemberVisualSummary {
  member: Member;
  latestFms: {
    id: string;
    total_score: number | null;
    has_pain_flag: boolean;
    asymmetry_count: number;
    assessed_at: string;
    status: string;
  } | null;
  previousFms: {
    id: string;
    total_score: number | null;
    has_pain_flag: boolean;
    asymmetry_count: number;
    assessed_at: string;
    status: string;
  } | null;
  latestFmsItems: FmsItemRecord[];
  previousFmsItems: FmsItemRecord[];
  latestSfma: {
    id: string;
    has_pain_flag: boolean;
    assessed_at: string;
    status: string;
  } | null;
  sfmaBreakouts: SfmaBreakoutRecord[];
  sfmaTopTierPain: SfmaTopTierRecord[];
}

export interface ReportRecommendation {
  priority: number;
  level: string;
  title: string;
  detail: string;
}

export interface AssessmentReport {
  id: string;
  assessment_id: string;
  share_token: string;
  created_at: string;
  recommendations: ReportRecommendation[];
  summary: {
    assessmentId: string;
    assessmentType: 'FMS' | 'SFMA';
    assessedAt: string;
    member: {
      id: string;
      name: string;
      gender: string;
      birthDate?: string | null;
      heightCm: number | null;
      weightKg: number | null;
      fitnessGoal: string;
      injuryHistory: string[];
    };
    coach: {
      displayName: string;
      gymName: string;
    };
    overallNotes: string;
    hasPainFlag: boolean;
    triggeredByAssessmentId: string | null;
    fms: {
      totalScore: number;
      maxScore: number;
      asymmetryCount: number;
      items: Array<FmsItemRecord & { nameZh: string; bilateral: boolean; clearingName: string | null }>;
      painItems: Array<{ movement_code: string; nameZh: string; pain_location: string; clearing_test_result: string }>;
      asymmetricItems: Array<{ movement_code: string; nameZh: string; left_score: number | null; right_score: number | null }>;
    } | null;
    sfma: {
      counts: Record<SfmaGrade, number>;
      topTierItems: Array<SfmaTopTierRecord & { nameZh: string; sideLabel: string }>;
      breakouts: SfmaBreakoutRecord[];
      rootCauseCounts: Record<SfmaRootCause, number>;
    } | null;
    linkedFms: {
      id: string;
      total_score: number | null;
      assessed_at: string;
      painItems: Array<{ movement_code: string; nameZh: string; pain_location: string; clearing_test_result?: string }>;
    } | null;
    linkedSfmaList: Array<{ id: string; status: string; assessed_at: string }>;
    retestComparison: any;
  };
}
