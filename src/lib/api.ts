import type {
  AssessmentDetail,
  AssessmentReport,
  Coach,
  FmsMovementCode,
  Member,
  MemberVisualSummary,
  SfmaBreakoutRecord,
} from '../types';
import { IS_STATIC_DEMO, resetStaticDemoData, staticDemoApi } from './staticDemoApi';

export { IS_STATIC_DEMO, resetStaticDemoData };

const TOKEN_KEY = 'fms_sfma_token';
const COACH_KEY = 'fms_sfma_coach';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredCoach(): Coach | null {
  try {
    const raw = localStorage.getItem(COACH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token: string, coach: Coach) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(COACH_KEY, JSON.stringify(coach));
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(COACH_KEY);
}

async function request<T>(url: string, options: RequestInit = {}, withAuth = true): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (withAuth) {
    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  const resp = await fetch(url, { ...options, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (resp.status === 401 && withAuth) {
      clearAuthSession();
      window.dispatchEvent(new CustomEvent('auth-expired'));
    }
    throw new Error(data.error || `请求失败 (${resp.status})`);
  }
  return data as T;
}

const remoteApi = {
  login: (username: string, password: string) =>
    request<{ token: string; coach: Coach }>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify({ username, password }) },
      false
    ),

  me: () => request<{ coach: Coach }>('/api/auth/me'),

  dashboard: () =>
    request<{
      kpis: {
        memberCount: number;
        assessmentCount: number;
        completedCount: number;
        painAlertMembers: number;
        monthRetests: number;
      };
      recentAssessments: Array<AssessmentDetail & { member_name: string; member_gender: string }>;
    }>('/api/dashboard'),

  listMembers: (q = '') =>
    request<{ members: Member[] }>(`/api/members${q ? `?q=${encodeURIComponent(q)}` : ''}`),

  createMember: (payload: {
    name: string;
    gender: '男' | '女' | '其他';
    birth_date?: string;
    phone?: string;
    height_cm?: number | null;
    weight_kg?: number | null;
    fitness_goal?: string;
    injury_history?: string[];
  }) => request<{ member: Member }>('/api/members', { method: 'POST', body: JSON.stringify(payload) }),

  getMember: (id: string) =>
    request<{
      member: Member;
      assessments: AssessmentDetail[];
      fmsHistory: Array<{
        id: string;
        total_score: number | null;
        asymmetry_count: number;
        has_pain_flag: boolean;
        assessed_at: string;
      }>;
    }>(`/api/members/${id}`),

  updateMember: (id: string, payload: Partial<Member>) =>
    request<{ member: Member }>(`/api/members/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getMemberVisualSummary: (id: string) =>
    request<MemberVisualSummary>(`/api/members/${id}/visual-summary`),

  listGuides: () =>
    request<{
      guides: Array<{
        code: string;
        module: 'FMS' | 'SFMA';
        title_zh: string;
        subtitle_zh: string;
        svg_key: string;
        scoring_criteria: Record<string, string>;
        cue_points: string;
        clearing_test_name: string | null;
      }>;
    }>('/api/guides'),

  createFms: (memberId: string) =>
    request<{ assessment: AssessmentDetail }>('/api/assessments/fms', {
      method: 'POST',
      body: JSON.stringify({ member_id: memberId }),
    }),

  createSfma: (memberId: string, triggeredByAssessmentId?: string) =>
    request<{ assessment: AssessmentDetail }>('/api/assessments/sfma', {
      method: 'POST',
      body: JSON.stringify({ member_id: memberId, triggered_by_assessment_id: triggeredByAssessmentId || null }),
    }),

  getAssessment: (id: string) => request<{ assessment: AssessmentDetail }>(`/api/assessments/${id}`),

  saveFmsItems: (
    assessmentId: string,
    payload: { items: unknown[]; overall_notes?: string; mark_completed?: boolean }
  ) =>
    request<{ assessment: AssessmentDetail }>(`/api/assessments/${assessmentId}/fms`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  transferFmsToSfma: (assessmentId: string, movementCodes: FmsMovementCode[]) =>
    request<{ sfma_assessment: AssessmentDetail; suggested_patterns: string[] }>(
      `/api/assessments/${assessmentId}/transfer-sfma`,
      {
        method: 'POST',
        body: JSON.stringify({ movement_codes: movementCodes }),
      }
    ),

  saveSfmaTopTier: (assessmentId: string, payload: { items: unknown[]; overall_notes?: string }) =>
    request<{ assessment: AssessmentDetail }>(`/api/assessments/${assessmentId}/sfma/top-tier`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  saveSfmaBreakout: (
    assessmentId: string,
    payload: Omit<SfmaBreakoutRecord, 'id' | 'assessment_id' | 'created_at' | 'top_tier_item_id'>
  ) =>
    request<{ assessment: AssessmentDetail }>(`/api/assessments/${assessmentId}/sfma/breakouts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteSfmaBreakout: (assessmentId: string, recordId: string) =>
    request<{ assessment: AssessmentDetail }>(`/api/assessments/${assessmentId}/sfma/breakouts/${recordId}`, {
      method: 'DELETE',
    }),

  completeAssessment: (assessmentId: string, overallNotes?: string) =>
    request<{ assessment: AssessmentDetail; report: AssessmentReport }>(
      `/api/assessments/${assessmentId}/complete`,
      {
        method: 'POST',
        body: JSON.stringify({ overall_notes: overallNotes }),
      }
    ),

  getReport: (assessmentId: string) => request<AssessmentReport>(`/api/reports/${assessmentId}`),

  getSharedReport: (token: string) => request<AssessmentReport>(`/api/share/${token}`, {}, false),

  uploadMedia: (filename: string, mimeType: string, dataBase64: string) =>
    request<{ url: string; filename: string }>('/api/uploads', {
      method: 'POST',
      body: JSON.stringify({ filename, mimeType, dataBase64 }),
    }),
};

export const api: typeof remoteApi = IS_STATIC_DEMO ? staticDemoApi : remoteApi;
