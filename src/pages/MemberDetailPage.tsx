import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Edit3,
  FileText,
  Link2,
  Play,
  Plus,
  Save,
  TrendingUp,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { FmsRadarChart } from '../components/FmsRadarChart';
import { FmsTrendChart } from '../components/FmsTrendChart';
import { InteractiveBodyMap } from '../components/InteractiveBodyMap';
import { usePhonePreview } from '../components/PhonePreviewShell';
import { buildMemberBodyHotspots } from '../lib/bodyMapHelper';
import type { AssessmentDetail, Member, MemberVisualSummary } from '../types';

interface Props {
  memberId: string;
  onNavigate: (hash: string) => void;
}

export const MemberDetailPage: React.FC<Props> = ({ memberId, onNavigate }) => {
  const { isMobileUi } = usePhonePreview();
  const [member, setMember] = useState<Member | null>(null);
  const [assessments, setAssessments] = useState<AssessmentDetail[]>([]);
  const [fmsHistory, setFmsHistory] = useState<
    Array<{ id: string; total_score: number | null; asymmetry_count: number; has_pain_flag: boolean; assessed_at: string }>
  >([]);
  const [visualSummary, setVisualSummary] = useState<MemberVisualSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Inline editing state
  const [editing, setEditing] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [injuryInput, setInjuryInput] = useState('');
  const [injuries, setInjuries] = useState<string[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [actionError, setActionError] = useState('');

  const loadMember = async (isCancelled = () => false) => {
    try {
      setLoading(true);
      const [res, vis] = await Promise.all([
        api.getMember(memberId),
        api.getMemberVisualSummary(memberId),
      ]);
      if (isCancelled()) return;
      setMember(res.member);
      setAssessments(res.assessments);
      setFmsHistory(res.fmsHistory);
      setVisualSummary(vis);
      setGoalInput(res.member.fitness_goal || '');
      setInjuries(res.member.injury_history || []);
      setError('');
    } catch (err: any) {
      if (!isCancelled()) setError(err?.message || '加载会员档案失败');
    } finally {
      if (!isCancelled()) setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    loadMember(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [memberId]);

  const hotspots = useMemo(() => {
    if (!visualSummary) return {} as ReturnType<typeof buildMemberBodyHotspots>;
    return buildMemberBodyHotspots({
      injuryHistory: visualSummary.member.injury_history,
      fmsItems: visualSummary.latestFmsItems,
      sfmaTopTier: visualSummary.sfmaTopTierPain,
      sfmaBreakouts: visualSummary.sfmaBreakouts,
    });
  }, [visualSummary]);

  const startFms = async () => {
    setActionError('');
    try {
      const res = await api.createFms(memberId);
      onNavigate(`#/fms/${res.assessment.id}`);
    } catch (err: any) {
      setActionError(err?.message || '发起 FMS 失败');
    }
  };

  const startSfma = async () => {
    setActionError('');
    try {
      const res = await api.createSfma(memberId);
      onNavigate(`#/sfma/${res.assessment.id}`);
    } catch (err: any) {
      setActionError(err?.message || '发起 SFMA 失败');
    }
  };

  const handleSaveProfile = async () => {
    if (!member) return;
    setSavingProfile(true);
    setActionError('');
    try {
      const res = await api.updateMember(member.id, {
        fitness_goal: goalInput.trim(),
        injury_history: injuries,
      });
      setMember(res.member);
      setVisualSummary((prev) => (prev ? { ...prev, member: res.member } : prev));
      setEditing(false);
    } catch (err: any) {
      setActionError(err?.message || '保存档案失败');
    } finally {
      setSavingProfile(false);
    }
  };

  const addInjuryTag = () => {
    const val = injuryInput.trim();
    if (val && !injuries.includes(val)) {
      setInjuries([...injuries, val]);
    }
    setInjuryInput('');
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 text-center text-sm text-[#647877]">
        正在加载会员详细档案...
      </div>
    );
  }

  if (error || !member) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error || '找不到该会员'}
        </div>
      </div>
    );
  }

  const renderFmsTrendChart = () => {
    if (fmsHistory.length === 0) return null;
    return (
      <div className="studio-card p-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0f2322]">
            <TrendingUp className="h-4 w-4 text-[#176C6B]" />
            FMS 历史得分趋势仪（满分 21 分）
          </div>
          <span className="text-[11px] text-[#647877]">14 分风险参考线</span>
        </div>
        <FmsTrendChart
          history={fmsHistory}
          onSelectAssessment={(id) => onNavigate(`#/reports/${id}`)}
        />
      </div>
    );
  };

  return (
    <div className={`mx-auto max-w-6xl space-y-5 ${isMobileUi ? 'p-4' : 'space-y-6 p-4 sm:p-6 lg:p-7'}`}>
      <button
        type="button"
        onClick={() => onNavigate('#/')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3a4b4a] hover:text-[#176C6B]"
      >
        <ArrowLeft className="h-4 w-4" />
        返回工作台
      </button>

      {actionError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      )}

      {/* Member Header Card */}
      <div className="studio-card p-5 sm:p-6">
        <div className={`flex flex-col justify-between gap-5 ${isMobileUi ? '' : 'md:flex-row md:items-start'}`}>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold text-[#0f2322]">{member.name}</h1>
              <span className="rounded-lg bg-[#f1f5f4] px-2.5 py-1 text-xs font-semibold text-[#3a4b4a]">
                {member.gender}
                {member.birth_date ? ` · ${member.birth_date}` : ''}
                {member.height_cm ? ` · ${member.height_cm}cm` : ''}
                {member.weight_kg ? ` / ${member.weight_kg}kg` : ''}
              </span>
              {member.phone && <span className="text-xs text-[#647877]">电话：{member.phone}</span>}
            </div>

            {!editing ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-[#3a4b4a]">
                  <span className="font-bold text-[#0f2322]">训练目标：</span>
                  <span>{member.fitness_goal || '暂无设定'}</span>
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold text-[#176C6B] hover:bg-[#176C6B]/10"
                  >
                    <Edit3 className="h-3 w-3" />
                    编辑目标与痛点
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[#647877]">既往伤病与主诉：</span>
                  {member.injury_history.length === 0 ? (
                    <span className="text-xs text-slate-400">暂无记录</span>
                  ) : (
                    member.injury_history.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800"
                      >
                        {tag}
                      </span>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-2 max-w-xl space-y-3 rounded-xl border border-[#176C6B]/25 bg-[#f1f5f4] p-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3a4b4a]">训练目标</label>
                  <input
                    type="text"
                    value={goalInput}
                    onChange={(e) => setGoalInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-[#176C6B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3a4b4a]">既往伤病/主诉痛点标签</label>
                  <div className="flex flex-wrap gap-1.5">
                    {injuries.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs text-amber-800"
                      >
                        {tag}
                        <button
                          type="button"
                          onClick={() => setInjuries(injuries.filter((i) => i !== tag))}
                          className="text-amber-600 hover:text-rose-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={injuryInput}
                      onChange={(e) => setInjuryInput(e.target.value)}
                      placeholder="输入伤病或痛点后点添加"
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#176C6B]"
                    />
                    <button
                      type="button"
                      onClick={addInjuryTag}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      添加
                    </button>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    disabled={savingProfile}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#176C6B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#125655]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingProfile ? '保存中...' : '保存修改'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600"
                  >
                    取消
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap gap-2.5">
            <button
              type="button"
              onClick={startFms}
              className="inline-flex items-center gap-2 rounded-xl bg-[#176C6B] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_22px_-6px_rgba(23,108,107,0.45)] transition hover:bg-[#125655]"
            >
              <Play className="h-4 w-4" />
              发起 FMS 评估
            </button>
            <button
              type="button"
              onClick={startSfma}
              className="inline-flex items-center gap-2 rounded-xl border border-[#C4633F]/30 bg-[#C4633F]/10 px-4 py-2.5 text-sm font-semibold text-[#a84b2c] transition hover:bg-[#C4633F]/15"
            >
              直接发起 SFMA 评估
            </button>
          </div>
        </div>
      </div>

      {/* Visual Overview: Radar + Body Heatmap */}
      <div className={`grid gap-5 ${isMobileUi ? 'grid-cols-1' : 'lg:grid-cols-12'}`}>
        <div className={`studio-card p-5 ${isMobileUi ? '' : 'lg:col-span-7'}`}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0f2322]">FMS 7 维动作态势雷达图</h2>
            {visualSummary?.previousFms && (
              <span className="rounded-full bg-[#C4633F]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#a84b2c]">
                含上次复测对比叠加
              </span>
            )}
          </div>
          {visualSummary && visualSummary.latestFmsItems.length > 0 ? (
            <FmsRadarChart
              theme="light"
              items={visualSummary.latestFmsItems}
              previousItems={visualSummary.previousFmsItems}
            />
          ) : (
            <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-[#f1f5f4] text-xs text-[#647877]">
              暂无 FMS 评分数据，点击右上角“发起 FMS 评估”后即可实时生成 7 维雷达图。
            </div>
          )}
        </div>

        <div className={`studio-card p-5 ${isMobileUi ? '' : 'lg:col-span-5'}`}>
          <h2 className="mb-3 text-sm font-bold text-[#0f2322]">身体疼痛与障碍热力定位</h2>
          <InteractiveBodyMap mode="heatmap" hotspots={hotspots} compact />
        </div>
      </div>

      {renderFmsTrendChart()}

      {/* Assessment Timeline */}
      <div className="studio-card p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#0f2322]">
            <Calendar className="h-4 w-4 text-[#176C6B]" />
            历史评估时间轴（FMS 筛查 & SFMA 诊断联动）
          </h2>
          <span className="text-xs text-[#647877]">共 {assessments.length} 条记录</span>
        </div>

        {assessments.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-[#647877]">该会员尚未开展任何运动功能评估</p>
            <button
              type="button"
              onClick={startFms}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#176C6B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#125655]"
            >
              立即开始首次 FMS 评估
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {assessments.map((a) => (
              <div
                key={a.id}
                className={`studio-inset flex flex-col justify-between gap-4 p-4 ${isMobileUi ? '' : 'sm:flex-row sm:items-center'}`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                        a.assessment_type === 'FMS'
                          ? 'bg-[#176C6B]/14 text-[#176C6B]'
                          : 'bg-[#C4633F]/14 text-[#a84b2c]'
                      }`}
                    >
                      {a.assessment_type === 'FMS' ? 'FMS 功能动作筛查' : 'SFMA 选择性动作评估'}
                    </span>

                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        a.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {a.status === 'COMPLETED' ? '已完成' : '进行中'}
                    </span>

                    {a.assessment_type === 'FMS' && a.total_score !== null && (
                      <span className="tabular-nums text-sm font-extrabold text-[#0f2322]">总分 {a.total_score}/21</span>
                    )}

                    {a.asymmetry_count > 0 && (
                      <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                        {a.asymmetry_count} 项左右不对称
                      </span>
                    )}

                    {a.has_pain_flag && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
                        <AlertTriangle className="h-3 w-3" />
                        疼痛预警
                      </span>
                    )}

                    {a.triggered_by_assessment_id && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                        <Link2 className="h-3 w-3" />
                        由 FMS 异常项联动转入
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-[#647877]">
                    评估时间：{a.assessed_at.slice(0, 10)}
                    {a.overall_notes ? ` · 备注：${a.overall_notes}` : ''}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {a.status === 'IN_PROGRESS' ? (
                    <button
                      type="button"
                      onClick={() => onNavigate(a.assessment_type === 'FMS' ? `#/fms/${a.id}` : `#/sfma/${a.id}`)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#176C6B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#125655]"
                    >
                      继续评估
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onNavigate(a.assessment_type === 'FMS' ? `#/fms/${a.id}` : `#/sfma/${a.id}`)}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        复核 / 修改
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate(`#/reports/${a.id}`)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f2322] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1b3a38]"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        查看报告
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
