import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  Crosshair,
  Plus,
  Search,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { FmsRadarChart } from '../components/FmsRadarChart';
import { FmsTrendChart, type FmsTrendPoint } from '../components/FmsTrendChart';
import { ScoreRingGauge } from '../components/ScoreRingGauge';
import { BODY_ZONE_MAP, InteractiveBodyMap, type BodyZoneId } from '../components/InteractiveBodyMap';
import { BottomSheet } from '../components/BottomSheet';
import { usePhonePreview } from '../components/PhonePreviewShell';
import { buildMemberBodyHotspots } from '../lib/bodyMapHelper';
import type { AssessmentDetail, Member, MemberVisualSummary } from '../types';

interface Props {
  onNavigate: (hash: string) => void;
}

const COMMON_INJURY_TAGS = [
  '右肩前侧偶发酸痛',
  '左膝运动弹响',
  '久坐下背紧绷',
  '颈肩紧张',
  '踝关节旧伤',
  '骨盆前倾/体态需求',
];

export const DashboardPage: React.FC<Props> = ({ onNavigate }) => {
  const { isMobileUi } = usePhonePreview();

  const [kpis, setKpis] = useState({
    memberCount: 0,
    assessmentCount: 0,
    completedCount: 0,
    painAlertMembers: 0,
    monthRetests: 0,
  });
  const [members, setMembers] = useState<Member[]>([]);
  const [recentAssessments, setRecentAssessments] = useState<Array<AssessmentDetail & { member_name: string }>>([]);
  const [focusedMemberId, setFocusedMemberId] = useState<string>('');
  const [visualSummary, setVisualSummary] = useState<MemberVisualSummary | null>(null);
  const [focusedFmsHistory, setFocusedFmsHistory] = useState<FmsTrendPoint[]>([]);
  const [loadingVisual, setLoadingVisual] = useState(false);
  const [bodySheetZone, setBodySheetZone] = useState<BodyZoneId | null>(null);

  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create member BottomSheet state
  const [showModal, setShowModal] = useState(false);
  const [showBodyPickerInModal, setShowBodyPickerInModal] = useState(false);
  const [pickedZones, setPickedZones] = useState<BodyZoneId[]>([]);
  const [form, setForm] = useState({
    name: '',
    gender: '男' as '男' | '女' | '其他',
    birth_date: '1995-06-01',
    phone: '',
    height_cm: '175',
    weight_kg: '70',
    fitness_goal: '',
    injury_history: [] as string[],
    customInjury: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const loadData = async (q = search) => {
    try {
      setLoading(true);
      const [dashRes, memRes] = await Promise.all([api.dashboard(), api.listMembers(q)]);
      setKpis(dashRes.kpis);
      setRecentAssessments(dashRes.recentAssessments);
      setMembers(memRes.members);
      if (memRes.members.length > 0) {
        setFocusedMemberId((prev) => {
          if (prev && memRes.members.some((m) => m.id === prev)) return prev;
          const withRetest = memRes.members.find((m) => (m.assessment_count || 0) >= 2);
          return withRetest?.id || memRes.members[0].id;
        });
      }
      setError('');
    } catch (err: any) {
      setError(err?.message || '数据加载失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData('');
  }, []);

  useEffect(() => {
    if (!focusedMemberId) {
      setVisualSummary(null);
      setFocusedFmsHistory([]);
      return;
    }
    let cancelled = false;
    setLoadingVisual(true);
    Promise.all([api.getMemberVisualSummary(focusedMemberId), api.getMember(focusedMemberId)])
      .then(([visRes, memDetail]) => {
        if (!cancelled) {
          setVisualSummary(visRes);
          setFocusedFmsHistory(memDetail.fmsHistory || []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVisualSummary(null);
          setFocusedFmsHistory([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingVisual(false);
      });
    return () => {
      cancelled = true;
    };
  }, [focusedMemberId]);

  const focusedHotspots = useMemo(() => {
    if (!visualSummary) return {} as ReturnType<typeof buildMemberBodyHotspots>;
    return buildMemberBodyHotspots({
      injuryHistory: visualSummary.member.injury_history,
      fmsItems: visualSummary.latestFmsItems,
      sfmaTopTier: visualSummary.sfmaTopTierPain,
      sfmaBreakouts: visualSummary.sfmaBreakouts,
    });
  }, [visualSummary]);

  const activeHotspotZones = useMemo(() => Object.keys(focusedHotspots) as BodyZoneId[], [focusedHotspots]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData(search);
  };

  const toggleInjuryTag = (tag: string) => {
    setForm((prev) => ({
      ...prev,
      injury_history: prev.injury_history.includes(tag)
        ? prev.injury_history.filter((t) => t !== tag)
        : [...prev.injury_history, tag],
    }));
  };

  const handleModalBodyZoneToggle = (zoneId: BodyZoneId, labelZh: string) => {
    const exists = pickedZones.includes(zoneId);
    setPickedZones((prev) => (exists ? prev.filter((z) => z !== zoneId) : [...prev, zoneId]));
    if (!exists && !form.injury_history.includes(labelZh)) {
      setForm((prev) => ({ ...prev, injury_history: [...prev.injury_history, labelZh] }));
    } else if (exists) {
      setForm((prev) => ({ ...prev, injury_history: prev.injury_history.filter((t) => t !== labelZh) }));
    }
  };

  const addCustomInjury = () => {
    const val = form.customInjury.trim();
    if (!val) return;
    if (!form.injury_history.includes(val)) {
      setForm((prev) => ({ ...prev, injury_history: [...prev.injury_history, val], customInjury: '' }));
    } else {
      setForm((prev) => ({ ...prev, customInjury: '' }));
    }
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.createMember({
        name: form.name.trim(),
        gender: form.gender,
        birth_date: form.birth_date || undefined,
        phone: form.phone.trim() || undefined,
        height_cm: form.height_cm ? Number(form.height_cm) : null,
        weight_kg: form.weight_kg ? Number(form.weight_kg) : null,
        fitness_goal: form.fitness_goal.trim() || '全面体能与动作质量提升',
        injury_history: form.injury_history,
      });
      setShowModal(false);
      setPickedZones([]);
      setForm({
        name: '',
        gender: '男',
        birth_date: '1995-06-01',
        phone: '',
        height_cm: '175',
        weight_kg: '70',
        fitness_goal: '',
        injury_history: [],
        customInjury: '',
      });
      onNavigate(`#/members/${res.member.id}`);
    } catch (err: any) {
      setError(err?.message || '新建失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStartFms = async (memberId: string) => {
    try {
      const res = await api.createFms(memberId);
      onNavigate(`#/fms/${res.assessment.id}`);
    } catch (err: any) {
      setError(err?.message || '发起 FMS 评估失败');
    }
  };

  const scoreDelta =
    visualSummary?.latestFms?.total_score !== null &&
    visualSummary?.latestFms?.total_score !== undefined &&
    visualSummary?.previousFms?.total_score !== null &&
    visualSummary?.previousFms?.total_score !== undefined
      ? visualSummary.latestFms.total_score - visualSummary.previousFms.total_score
      : null;

  const renderMemberQuickPills = () => (
    <div className="no-scrollbar -mx-1 flex items-center gap-2 overflow-x-auto px-1 py-0.5">
      {members.slice(0, 8).map((m) => {
        const active = m.id === focusedMemberId;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => setFocusedMemberId(m.id)}
            className={`pressable shrink-0 rounded-full border px-4 py-1.5 text-xs font-bold transition ${
              active
                ? 'border-[#176C6B] bg-[#176C6B] text-white shadow-[0_6px_16px_-6px_rgba(23,108,107,0.55)]'
                : 'border-[#102626]/8 bg-[#fafdfc] text-[#3a4b4a] hover:border-[#176C6B]/30'
            }`}
          >
            {m.name}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={isMobileUi ? 'space-y-4 px-4 pb-6 pt-3' : 'space-y-6 p-4 sm:p-6 lg:p-7'}>
      {/* Header */}
      {isMobileUi ? (
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-[24px] font-extrabold tracking-tight text-[#0f2322] leading-tight">
              动衡工作台
            </h1>
            <p className="mt-0.5 text-xs font-semibold text-[#176C6B]">
              FMS · SFMA 运动评估
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            aria-label="新建会员档案"
            className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#176C6B] text-white shadow-[0_10px_22px_-8px_rgba(23,108,107,0.65)] transition hover:bg-[#125655]"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>
      ) : (
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0f2322]">工作台与体能动作态势</h1>
            <p className="mt-1 text-sm text-[#647877]">
              一屏总览会员动作雷达、身体疼痛热力定位与历史复测变化，快速发起 FMS / SFMA 评估。
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="pressable inline-flex items-center justify-center gap-2 rounded-xl bg-[#176C6B] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_-6px_rgba(23,108,107,0.45)] transition hover:bg-[#125655]"
          >
            <UserPlus className="h-4 w-4" />
            新建会员档案
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">{error}</div>
      )}

      {isMobileUi ? (
        <>
          {/* Member Quick Switcher Pills */}
          {members.length > 0 && renderMemberQuickPills()}

          {/* Mobile Hero Focus Card (Matching Approved Concept) */}
          <div className="studio-dark-hero rounded-[24px] p-4 text-white">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => visualSummary && onNavigate(`#/members/${visualSummary.member.id}`)}
                  className="inline-flex items-center gap-1 text-left text-[15px] font-bold text-white hover:text-[#5eead4]"
                >
                  <span className="truncate">
                    {visualSummary ? `${visualSummary.member.name} · FMS 7维态势` : '选择会员查看态势'}
                  </span>
                  {visualSummary && <ChevronRight className="h-4 w-4 shrink-0 text-teal-200/75" />}
                </button>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                  {visualSummary?.latestFms?.has_pain_flag && (
                    <span className="rounded-full bg-rose-500/25 px-2 py-0.5 font-semibold text-rose-200">
                      含疼痛预警
                    </span>
                  )}
                  {visualSummary?.latestFms && (
                    <span className="text-teal-200/75">
                      {visualSummary.latestFms.assessed_at.slice(0, 10)} 评估
                    </span>
                  )}
                </div>
              </div>

              {visualSummary?.latestFms && (
                <ScoreRingGauge
                  score={visualSummary.latestFms.total_score}
                  delta={scoreDelta}
                  size={66}
                  strokeWidth={6}
                  theme="dark"
                />
              )}
            </div>

            <div className="mt-1">
              {loadingVisual ? (
                <div className="flex h-56 items-center justify-center text-xs text-teal-200/80">
                  正在加载动作态势雷达...
                </div>
              ) : visualSummary && visualSummary.latestFmsItems.length > 0 ? (
                <FmsRadarChart
                  theme="dark"
                  compact
                  items={visualSummary.latestFmsItems}
                  previousItems={visualSummary.previousFmsItems}
                />
              ) : (
                <div className="my-2 flex h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/5 p-5 text-center">
                  <p className="text-sm font-semibold text-teal-100">暂无 FMS 雷达维度数据</p>
                  <p className="mt-1 text-xs text-teal-200/75">完成 7 项基础筛查后自动绘制</p>
                </div>
              )}
            </div>

            {visualSummary && (
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => onNavigate(`#/members/${visualSummary.member.id}`)}
                  className="pressable rounded-full border border-white/15 bg-white/8 px-3.5 py-2 text-xs font-semibold text-teal-50 hover:bg-white/15"
                >
                  完整档案
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickStartFms(visualSummary.member.id)}
                  className="pressable inline-flex items-center gap-1.5 rounded-full bg-[#2FD3C5] px-4 py-2 text-xs font-extrabold text-[#0f2322] shadow-[0_8px_20px_-6px_rgba(47,211,197,0.55)] hover:bg-teal-300"
                >
                  开始评估
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Mobile 2-Column Bento Row: History Trend + 3D Body Heatmap */}
          <div className="grid grid-cols-2 gap-3">
            {/* Left Bento: Apple-Health Trend Card */}
            <div className="studio-card flex flex-col justify-between p-3.5">
              <div className="mb-1 flex items-center justify-between gap-1">
                <span className="flex items-center gap-1 text-xs font-extrabold text-[#0f2322]">
                  <TrendingUp className="h-3.5 w-3.5 text-[#176C6B]" />
                  历史趋势
                </span>
                {visualSummary && (
                  <button
                    type="button"
                    onClick={() => onNavigate(`#/members/${visualSummary.member.id}`)}
                    className="text-[10px] font-semibold text-[#176C6B]"
                  >
                    全部
                  </button>
                )}
              </div>
              <FmsTrendChart
                history={focusedFmsHistory}
                compact
                onSelectAssessment={(id) => onNavigate(`#/reports/${id}`)}
              />
            </div>

            {/* Right Bento: 3D Flip Body Hotspot Card */}
            <div className="studio-card flex flex-col justify-between p-3.5">
              <div className="mb-1.5 flex items-center justify-between gap-1">
                <span className="text-xs font-extrabold text-[#0f2322]">3D 痛点热区</span>
                {activeHotspotZones.length > 0 && (
                  <span className="tabular-nums rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                    {activeHotspotZones.length}处
                  </span>
                )}
              </div>

              <InteractiveBodyMap
                mode="heatmap"
                layout="single-flip"
                compact
                hideLegend
                hideDetailPanel
                hotspots={focusedHotspots}
                onSelectZone={(zoneId) => setBodySheetZone(zoneId)}
              />

              <button
                type="button"
                onClick={() => {
                  if (activeHotspotZones[0]) setBodySheetZone(activeHotspotZones[0]);
                }}
                disabled={activeHotspotZones.length === 0}
                className={`mt-1.5 w-full truncate rounded-lg px-2 py-1 text-[10px] font-semibold ${
                  activeHotspotZones.length > 0
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-[#f1f5f4] text-[#647877]'
                }`}
              >
                {activeHotspotZones.length > 0
                  ? `点红点查看 ${BODY_ZONE_MAP[activeHotspotZones[0]]?.labelZh} 明细`
                  : '当前暂无标红痛点'}
              </button>
            </div>
          </div>

          {/* Mobile Compact 2x2 KPI Strip */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="studio-card flex items-center justify-between p-3.5">
              <div>
                <div className="text-[11px] font-medium text-[#647877]">在管会员</div>
                <div className="tabular-nums mt-0.5 text-xl font-extrabold text-[#0f2322]">{kpis.memberCount}</div>
              </div>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#176C6B]/10 text-[#176C6B]">
                <Users className="h-4 w-4" />
              </div>
            </div>
            <div className="studio-card flex items-center justify-between p-3.5">
              <div>
                <div className="text-[11px] font-medium text-[#647877]">累计报告</div>
                <div className="tabular-nums mt-0.5 text-xl font-extrabold text-[#0f2322]">{kpis.completedCount}</div>
              </div>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#C4633F]/12 text-[#C4633F]">
                <ClipboardCheck className="h-4 w-4" />
              </div>
            </div>
            <div className="studio-card flex items-center justify-between p-3.5">
              <div>
                <div className="text-[11px] font-medium text-[#647877]">疼痛预警</div>
                <div className="tabular-nums mt-0.5 text-xl font-extrabold text-rose-600">{kpis.painAlertMembers}</div>
              </div>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/12 text-rose-600">
                <AlertTriangle className="h-4 w-4" />
              </div>
            </div>
            <div className="studio-card flex items-center justify-between p-3.5">
              <div>
                <div className="text-[11px] font-medium text-[#647877]">本月复测</div>
                <div className="tabular-nums mt-0.5 text-xl font-extrabold text-[#0f2322]">{kpis.monthRetests}</div>
              </div>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600/12 text-emerald-700">
                <CalendarClock className="h-4 w-4" />
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Desktop 4 KPI Tiles */}
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <div className="studio-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#176C6B]/10 text-[#176C6B]">
                  <Users className="h-4 w-4" />
                </div>
                <span className="rounded-md bg-[#f1f5f4] px-2 py-0.5 text-[11px] font-semibold text-[#3a4b4a]">
                  双体系互通
                </span>
              </div>
              <div className="mt-3 text-xs font-medium text-[#647877]">在管会员总数</div>
              <div className="tabular-nums mt-0.5 text-2xl font-extrabold text-[#0f2322]">{kpis.memberCount}</div>
            </div>

            <div className="studio-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#C4633F]/12 text-[#C4633F]">
                  <ClipboardCheck className="h-4 w-4" />
                </div>
                <span className="rounded-md bg-[#f1f5f4] px-2 py-0.5 text-[11px] font-semibold text-[#3a4b4a]">
                  含 {kpis.completedCount} 份报告
                </span>
              </div>
              <div className="mt-3 text-xs font-medium text-[#647877]">累计评估次数</div>
              <div className="tabular-nums mt-0.5 text-2xl font-extrabold text-[#0f2322]">{kpis.assessmentCount}</div>
            </div>

            <div className="studio-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/12 text-rose-600">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                  疼痛阳性触发
                </span>
              </div>
              <div className="mt-3 text-xs font-medium text-[#647877]">疼痛预警会员</div>
              <div className="tabular-nums mt-0.5 text-2xl font-extrabold text-rose-600">{kpis.painAlertMembers}</div>
            </div>

            <div className="studio-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600/12 text-emerald-700">
                  <CalendarClock className="h-4 w-4" />
                </div>
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  周期追踪中
                </span>
              </div>
              <div className="mt-3 text-xs font-medium text-[#647877]">本月评测 / 复测</div>
              <div className="tabular-nums mt-0.5 text-2xl font-extrabold text-[#0f2322]">{kpis.monthRetests}</div>
            </div>
          </div>

          {/* Desktop Asymmetric Studio Bento: Dark Radar Key Card (7 cols) + Body Risk Heatmap (5 cols) */}
          <div className="grid items-start gap-5 xl:grid-cols-12">
            <div className="studio-dark-hero flex flex-col gap-4 rounded-[22px] p-5 text-white sm:p-6 xl:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-2.5">
                  <div>
                    <div className="text-xs font-semibold text-[#5eead4]">动作态势雷达聚焦</div>
                    <h2 className="mt-0.5 text-lg font-bold text-white">
                      {visualSummary ? `${visualSummary.member.name} · FMS 7 维动作表现` : '选择会员查看态势'}
                    </h2>
                  </div>

                  {/* Member Quick Switcher Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {members.slice(0, 5).map((m) => {
                      const active = m.id === focusedMemberId;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setFocusedMemberId(m.id)}
                          className={`pressable rounded-full px-3 py-1 text-xs font-semibold transition ${
                            active
                              ? 'bg-[#2FD3C5] text-[#0f2322] shadow-xs'
                              : 'bg-white/10 text-teal-100 hover:bg-white/20'
                          }`}
                        >
                          {m.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {visualSummary?.latestFms && (
                  <ScoreRingGauge
                    score={visualSummary.latestFms.total_score}
                    delta={scoreDelta}
                    size={78}
                    strokeWidth={6.5}
                    theme="dark"
                  />
                )}
              </div>

              <div className="mt-1">
                {loadingVisual ? (
                  <div className="flex h-64 items-center justify-center text-xs text-teal-200/80">
                    正在加载动作态势雷达...
                  </div>
                ) : visualSummary && visualSummary.latestFmsItems.length > 0 ? (
                  <FmsRadarChart
                    theme="dark"
                    items={visualSummary.latestFmsItems}
                    previousItems={visualSummary.previousFmsItems}
                  />
                ) : (
                  <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/5 p-6 text-center">
                    <p className="text-sm font-semibold text-teal-100">暂无 FMS 雷达维度数据</p>
                    <p className="mt-1 text-xs text-teal-200/75">完成 7 项基础筛查后，此处将自动绘制 7 维评分与复测对比轮廓。</p>
                    {visualSummary && (
                      <button
                        type="button"
                        onClick={() => handleQuickStartFms(visualSummary.member.id)}
                        className="pressable mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#2FD3C5] px-4 py-2 text-xs font-bold text-[#0f2322] hover:bg-teal-300"
                      >
                        立即发起 FMS 评估
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-5 xl:col-span-5">
              {/* Right Card: Interactive Anatomical Body Risk Heatmap */}
              <div className="studio-card flex flex-col justify-between p-5 sm:p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[#C4633F]">可交互解剖疼痛热力图</div>
                      <h2 className="mt-0.5 text-lg font-bold text-[#0f2322]">
                        {visualSummary ? `${visualSummary.member.name} · 身体风险热区` : '身体疼痛热区'}
                      </h2>
                    </div>
                    {visualSummary && (
                      <button
                        type="button"
                        onClick={() => onNavigate(`#/members/${visualSummary.member.id}`)}
                        className="pressable rounded-lg border border-[#102626]/10 bg-[#f1f5f4] px-2.5 py-1 text-xs font-semibold text-[#176C6B] hover:bg-[#176C6B]/10"
                      >
                        完整档案
                      </button>
                    )}
                  </div>

                  <div className="mt-3">
                    <InteractiveBodyMap mode="heatmap" layout="dual" hotspots={focusedHotspots} compact />
                  </div>
                </div>
              </div>

              {/* Desktop Trend Preview */}
              {focusedFmsHistory.length > 0 && (
                <div className="studio-card p-5">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#0f2322]">
                      <TrendingUp className="h-3.5 w-3.5 text-[#176C6B]" />
                      历史评分趋势（左右搓擦查看）
                    </span>
                  </div>
                  <FmsTrendChart
                    history={focusedFmsHistory}
                    compact
                    onSelectAssessment={(id) => onNavigate(`#/reports/${id}`)}
                  />
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Bottom Split: Members Directory + Recent Timeline */}
      <div className={`grid gap-4 ${isMobileUi ? 'grid-cols-1' : 'gap-5 xl:grid-cols-12'}`}>
        <div className={isMobileUi ? 'space-y-3' : 'space-y-4 xl:col-span-8'}>
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-[#647877]" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (!e.target.value) loadData('');
                }}
                placeholder="搜索会员姓名、手机号或健身目标..."
                className="w-full rounded-xl border border-[#102626]/10 bg-[#fafdfc] py-2 pl-10 pr-4 text-sm text-[#0f2322] outline-none focus:border-[#176C6B]"
              />
            </div>
            <button
              type="submit"
              className="pressable rounded-xl border border-[#102626]/10 bg-[#fafdfc] px-4 py-2 text-sm font-semibold text-[#3a4b4a] transition hover:bg-[#f1f5f4]"
            >
              筛选
            </button>
          </form>

          {loading ? (
            <div className="studio-card p-8 text-center text-sm text-[#647877]">正在加载会员档案...</div>
          ) : members.length === 0 ? (
            <div className="studio-card border-dashed p-10 text-center">
              <p className="text-sm text-[#647877]">未找到匹配的会员档案</p>
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#176C6B] hover:underline"
              >
                <Plus className="h-4 w-4" />
                立即新建会员
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {members.map((m) => {
                const isFocused = m.id === focusedMemberId;
                return (
                  <div
                    key={m.id}
                    className={`studio-card flex flex-col justify-between gap-3.5 p-4 transition sm:p-5 ${
                      isMobileUi ? '' : 'sm:flex-row sm:items-center'
                    } ${isFocused ? 'border-[#176C6B] ring-2 ring-[#176C6B]/18' : 'hover:border-[#176C6B]/40'}`}
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate(`#/members/${m.id}`)}
                          className="text-base font-bold text-[#0f2322] hover:text-[#176C6B] sm:text-lg"
                        >
                          {m.name}
                        </button>
                        <span className="rounded-md bg-[#f1f5f4] px-2 py-0.5 text-xs font-medium text-[#3a4b4a]">
                          {m.gender}
                          {m.height_cm ? ` · ${m.height_cm}cm` : ''}
                          {m.weight_kg ? ` / ${m.weight_kg}kg` : ''}
                        </span>

                        {m.latest_fms ? (
                          <span
                            className={`tabular-nums inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              m.latest_fms.has_pain_flag
                                ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : (m.latest_fms.total_score ?? 0) >= 14
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-amber-200 bg-amber-50 text-amber-800'
                            }`}
                          >
                            FMS：{m.latest_fms.total_score ?? '--'}/21 分
                            {m.latest_fms.has_pain_flag && ' · 痛'}
                          </span>
                        ) : (
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-500">
                            未做 FMS
                          </span>
                        )}

                        {m.latest_sfma && (
                          <span className="rounded-full border border-[#176C6B]/20 bg-[#176C6B]/10 px-2.5 py-0.5 text-xs font-semibold text-[#176C6B]">
                            已关联 SFMA
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-[#3a4b4a] sm:text-sm">
                        目标：<span className="font-semibold text-[#0f2322]">{m.fitness_goal || '综合体能提升'}</span>
                      </div>

                      {m.injury_history.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {m.injury_history.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-md border border-amber-200 bg-amber-50/80 px-2 py-0.5 text-[11px] font-medium text-amber-800"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFocusedMemberId(m.id)}
                        className={`pressable inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                          isFocused
                            ? 'border-[#176C6B] bg-[#176C6B]/10 text-[#176C6B]'
                            : 'border-[#102626]/10 bg-[#f1f5f4] text-[#3a4b4a] hover:bg-[#176C6B]/10'
                        }`}
                      >
                        <Crosshair className="h-3.5 w-3.5" />
                        {isFocused ? '当前聚焦' : '聚焦'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate(`#/members/${m.id}`)}
                        className="pressable rounded-xl border border-[#102626]/12 bg-[#fafdfc] px-3 py-2 text-xs font-semibold text-[#3a4b4a] transition hover:bg-[#f1f5f4]"
                      >
                        档案
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickStartFms(m.id)}
                        className="pressable inline-flex items-center gap-1 rounded-xl bg-[#176C6B] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#125655]"
                      >
                        发起 FMS
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className={isMobileUi ? '' : 'xl:col-span-4'}>
          <div className="studio-card p-4 sm:p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0f2322]">
              <Activity className="h-4 w-4 text-[#176C6B]" />
              最近评估记录
            </div>
            <div className="mt-3 space-y-2.5">
              {recentAssessments.length === 0 ? (
                <p className="text-xs text-[#647877]">暂无评估动态</p>
              ) : (
                recentAssessments.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      if (a.status === 'COMPLETED') {
                        onNavigate(`#/reports/${a.id}`);
                      } else {
                        onNavigate(a.assessment_type === 'FMS' ? `#/fms/${a.id}` : `#/sfma/${a.id}`);
                      }
                    }}
                    className="pressable studio-inset flex w-full items-center justify-between p-3 text-left transition hover:border-[#176C6B]/40 hover:bg-white"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#0f2322]">{a.member_name}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            a.assessment_type === 'FMS'
                              ? 'bg-[#176C6B]/15 text-[#176C6B]'
                              : 'bg-[#C4633F]/15 text-[#a84b2c]'
                          }`}
                        >
                          {a.assessment_type}
                        </span>
                        {a.has_pain_flag && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                            痛
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] text-[#647877]">
                        {a.assessed_at.slice(0, 10)} · {a.status === 'COMPLETED' ? '已完成' : '进行中'}
                      </div>
                    </div>
                    <div className="tabular-nums text-right">
                      {a.assessment_type === 'FMS' ? (
                        <div className="text-sm font-extrabold text-[#0f2322]">{a.total_score ?? '--'}/21</div>
                      ) : (
                        <div className="text-xs font-semibold text-[#C4633F]">拆解报告</div>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Body Hotspot Detail BottomSheet (Mobile Bento Tap) */}
      <BottomSheet
        open={Boolean(bodySheetZone)}
        onClose={() => setBodySheetZone(null)}
        title={bodySheetZone ? `${BODY_ZONE_MAP[bodySheetZone]?.labelZh} · 风险明细` : '身体热区明细'}
        subtitle={visualSummary ? `${visualSummary.member.name} 解剖痛点定位` : undefined}
      >
        {bodySheetZone && (
          <div className="space-y-4">
            <InteractiveBodyMap
              mode="heatmap"
              layout="single-flip"
              compact
              hotspots={focusedHotspots}
              initialFocusedZone={bodySheetZone}
              onSelectZone={(id) => setBodySheetZone(id)}
            />
            {(!focusedHotspots[bodySheetZone] || focusedHotspots[bodySheetZone].length === 0) && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                该区域暂无记录到的疼痛或受限问题。
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Create Member BottomSheet */}
      <BottomSheet
        open={showModal}
        onClose={() => setShowModal(false)}
        title="新建会员档案"
        subtitle="完善体征与主诉痛点后直接发起首次评估"
        allowExpand
      >
        <form onSubmit={handleCreateMember} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3a4b4a]">会员姓名 *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="如：陈思远"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#176C6B]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3a4b4a]">性别</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as '男' | '女' | '其他' })}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#176C6B]"
              >
                <option value="男">男</option>
                <option value="女">女</option>
                <option value="其他">其他</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3a4b4a]">身高 (cm)</label>
              <input
                type="number"
                value={form.height_cm}
                onChange={(e) => setForm({ ...form, height_cm: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm outline-none focus:border-[#176C6B]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3a4b4a]">体重 (kg)</label>
              <input
                type="number"
                value={form.weight_kg}
                onChange={(e) => setForm({ ...form, weight_kg: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm outline-none focus:border-[#176C6B]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3a4b4a]">出生日期</label>
              <input
                type="date"
                value={form.birth_date}
                onChange={(e) => setForm({ ...form, birth_date: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs outline-none focus:border-[#176C6B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3a4b4a]">联系电话</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="选填"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#176C6B]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3a4b4a]">健身目标</label>
              <input
                type="text"
                value={form.fitness_goal}
                onChange={(e) => setForm({ ...form, fitness_goal: e.target.value })}
                placeholder="增肌 / 减脂 / 运动表现..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#176C6B]"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-[#3a4b4a]">既往伤病与当前主诉痛点</label>
              <button
                type="button"
                onClick={() => setShowBodyPickerInModal(!showBodyPickerInModal)}
                className="text-xs font-semibold text-[#176C6B] hover:underline"
              >
                {showBodyPickerInModal ? '收起人体点选' : '展开 3D 人体图点选'}
              </button>
            </div>

            {showBodyPickerInModal && (
              <div className="mb-3">
                <InteractiveBodyMap
                  mode="picker"
                  selectedZones={pickedZones}
                  onToggleZone={handleModalBodyZoneToggle}
                  compact
                />
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {COMMON_INJURY_TAGS.map((tag) => {
                const active = form.injury_history.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleInjuryTag(tag)}
                    className={`pressable rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-[#176C6B] bg-[#176C6B]/10 text-[#176C6B]'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={form.customInjury}
                onChange={(e) => setForm({ ...form, customInjury: e.target.value })}
                placeholder="补充其他伤病或疼痛部位..."
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#176C6B]"
              />
              <button
                type="button"
                onClick={addCustomInjury}
                className="pressable rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                添加
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="pressable rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="pressable rounded-xl bg-[#176C6B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#125655] disabled:opacity-60"
            >
              {submitting ? '保存中...' : '创建并进入档案'}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
};
