import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Printer,
  TrendingUp,
} from 'lucide-react';
import { api } from '../lib/api';
import { ROOT_CAUSE_META, SFMA_GRADE_META } from '../data/sfmaConfig';
import { FmsRadarChart } from '../components/FmsRadarChart';
import { InteractiveBodyMap } from '../components/InteractiveBodyMap';
import { ScoreRingGauge } from '../components/ScoreRingGauge';
import { usePhonePreview } from '../components/PhonePreviewShell';
import { buildMemberBodyHotspots } from '../lib/bodyMapHelper';
import type { AssessmentReport, FmsItemRecord, FmsMovementCode, SfmaGrade } from '../types';

interface Props {
  mode: 'coach' | 'share';
  assessmentId?: string;
  shareToken?: string;
  onNavigate?: (hash: string) => void;
}

export const ReportPage: React.FC<Props> = ({ mode, assessmentId, shareToken, onNavigate }) => {
  const { isMobileUi } = usePhonePreview();
  const [report, setReport] = useState<AssessmentReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const data =
          mode === 'share' && shareToken
            ? await api.getSharedReport(shareToken)
            : await api.getReport(assessmentId || '');
        setReport(data);
        setError('');
      } catch (err: any) {
        setError(err?.message || '评估报告加载失败');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [mode, assessmentId, shareToken]);

  const previousFmsItemsForRadar = useMemo<FmsItemRecord[]>(() => {
    const deltas = report?.summary?.retestComparison?.itemDeltas;
    if (!Array.isArray(deltas) || !report?.summary?.fms) return [];
    return deltas
      .filter((d: any) => d.previousScore !== null && d.previousScore !== undefined)
      .map((d: any) => ({
        movement_code: d.movement_code as FmsMovementCode,
        left_score: null,
        right_score: null,
        final_score: Number(d.previousScore),
        is_asymmetric: false,
        clearing_test_result: 'NA',
        pain_location: '',
        media_urls: [],
        notes: '',
        nameZh: d.nameZh,
      }));
  }, [report]);

  const reportHotspots = useMemo(() => {
    if (!report) return {} as ReturnType<typeof buildMemberBodyHotspots>;
    const linkedFmsAsItems: FmsItemRecord[] = (report.summary.linkedFms?.painItems || []).map((p) => ({
      movement_code: p.movement_code as FmsMovementCode,
      left_score: null,
      right_score: null,
      final_score: 0,
      is_asymmetric: false,
      clearing_test_result: (p.clearing_test_result as FmsItemRecord['clearing_test_result']) || 'NA',
      pain_location: p.pain_location,
      media_urls: [],
      notes: '',
      nameZh: p.nameZh,
    }));

    return buildMemberBodyHotspots({
      injuryHistory: report.summary.member.injuryHistory,
      fmsItems: report.summary.fms ? report.summary.fms.items : linkedFmsAsItems,
      sfmaTopTier: report.summary.sfma?.topTierItems || [],
      sfmaBreakouts: report.summary.sfma?.breakouts || [],
    });
  }, [report]);

  const handleCopyShareLink = async () => {
    if (!report) return;
    const basePath = window.location.pathname.endsWith('/')
      ? window.location.pathname
      : window.location.pathname.endsWith('.html')
        ? window.location.pathname.replace(/[^/]+$/, '')
        : `${window.location.pathname}/`;
    const url = `${window.location.origin}${basePath}#/share/${report.share_token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('复制下方会员只读分享链接：', url);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center text-sm text-[#647877]">
        正在生成并加载运动功能评估报告...
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error || '找不到报告'}
        </div>
      </div>
    );
  }

  const { summary, recommendations } = report;

  return (
    <div className={mode === 'share' ? 'min-h-screen bg-[#eef3f2] py-4 sm:py-6' : 'py-4 sm:py-5'}>
      <div className={`mx-auto max-w-4xl space-y-4 ${isMobileUi ? 'px-3.5' : 'space-y-5 px-4 sm:px-6'} print-full-width`}>
        {mode === 'coach' && onNavigate && (
          <div className="no-print studio-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <button
              type="button"
              onClick={() => onNavigate(`#/members/${summary.member.id}`)}
              className="pressable inline-flex items-center gap-1.5 text-xs font-semibold text-[#3a4b4a] hover:text-[#176C6B]"
            >
              <ArrowLeft className="h-4 w-4" />
              返回 {summary.member.name} 的档案
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="pressable inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#3a4b4a] hover:bg-[#f1f5f4]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? '已复制分享链接' : '复制分享链接'}
              </button>

              {!isMobileUi && (
                <button
                  type="button"
                  onClick={() => onNavigate(`#/share/${report.share_token}`)}
                  className="pressable inline-flex items-center gap-1.5 rounded-xl border border-[#C4633F]/30 bg-[#C4633F]/10 px-3.5 py-2 text-xs font-semibold text-[#a84b2c] hover:bg-[#C4633F]/15"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  预览分享页
                </button>
              )}

              <button
                type="button"
                onClick={() => window.print()}
                className="pressable inline-flex items-center gap-1.5 rounded-xl bg-[#176C6B] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#125655]"
              >
                <Printer className="h-3.5 w-3.5" />
                {isMobileUi ? '导出 PDF' : '打印 / 导出 PDF'}
              </button>
            </div>
          </div>
        )}

        {mode === 'share' && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#176C6B]/20 bg-[#fafdfc]/90 px-4 py-2.5 text-xs text-[#0f2322] shadow-xs backdrop-blur-md">
            <span className="font-semibold">会员专属只读评估报告 · 支持长按或微信直接查收</span>
            <button
              type="button"
              onClick={() => window.print()}
              className="pressable inline-flex items-center gap-1 rounded-xl bg-[#176C6B] px-3 py-1.5 font-semibold text-white"
            >
              <Printer className="h-3 w-3" />
              保存 PDF
            </button>
          </div>
        )}

        {/* Main Report Document Card */}
        <div className={`studio-card space-y-6 ${isMobileUi ? 'p-4' : 'p-6 sm:p-8'} print-full-width`}>
          {/* Header */}
          <div className={`flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 ${isMobileUi ? '' : 'sm:flex-row sm:items-start'}`}>
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-[#176C6B]">
                <Activity className="h-4 w-4" />
                {summary.coach.gymName} · 运动功能评估报告
              </div>
              <h1 className={`mt-2 font-extrabold text-[#0f2322] ${isMobileUi ? 'text-xl' : 'text-2xl'}`}>
                {summary.member.name} · {summary.assessmentType === 'FMS' ? 'FMS 功能动作筛查报告' : 'SFMA 选择性动作诊断报告'}
              </h1>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#3a4b4a]">
                <span>性别：{summary.member.gender}</span>
                {summary.member.heightCm && <span>身高：{summary.member.heightCm} cm</span>}
                {summary.member.weightKg && <span>体重：{summary.member.weightKg} kg</span>}
                <span>评估日期：{summary.assessedAt.slice(0, 10)}</span>
                <span>评估教练：{summary.coach.displayName}</span>
              </div>
              {summary.member.fitnessGoal && (
                <div className="mt-1.5 text-xs text-[#3a4b4a]">
                  健身目标：<strong className="text-[#0f2322]">{summary.member.fitnessGoal}</strong>
                </div>
              )}
            </div>

            {summary.fms && (
              <div className="flex shrink-0 items-center gap-4 rounded-2xl border border-[#176C6B]/18 bg-[#f1f5f4] px-4 py-3">
                <ScoreRingGauge
                  score={summary.fms.totalScore}
                  delta={summary.retestComparison?.totalScoreDelta ?? null}
                  size={78}
                  strokeWidth={6.5}
                  theme="light"
                />
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-[#176C6B]">FMS 综合评价</div>
                  <div className="font-medium text-[#3a4b4a]">不对称：{summary.fms.asymmetryCount} 项</div>
                  <div className={`font-semibold ${summary.fms.painItems.length > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    疼痛预警：{summary.fms.painItems.length} 项
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Interactive Visual Summary: Radar + Body Heatmap */}
          <div className={`grid gap-4 print-break-inside-avoid ${summary.fms && !isMobileUi ? 'md:grid-cols-12' : 'grid-cols-1'}`}>
            {summary.fms && (
              <div className={`studio-inset p-4 ${!isMobileUi ? 'md:col-span-7' : ''}`}>
                <h2 className="mb-2 text-sm font-bold text-[#0f2322]">7 维动作态势雷达图</h2>
                <FmsRadarChart theme="light" items={summary.fms.items} previousItems={previousFmsItemsForRadar} compact />
              </div>
            )}
            <div className={`studio-inset p-4 ${summary.fms && !isMobileUi ? 'md:col-span-5' : ''}`}>
              <h2 className="mb-2 text-sm font-bold text-[#0f2322]">身体疼痛与障碍热力图</h2>
              <InteractiveBodyMap mode="heatmap" hotspots={reportHotspots} compact />
            </div>
          </div>

          {/* FMS Details */}
          {summary.fms && (
            <div className="space-y-4 print-break-inside-avoid">
              <h2 className="text-base font-bold text-[#0f2322]">7 大功能动作得分明细</h2>

              {summary.fms.painItems.length > 0 && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-4 w-4" />
                    红灯疼痛 / 排除测试阳性项预警：
                  </div>
                  <div className="mt-1">
                    {summary.fms.painItems
                      .map((p) => `${p.nameZh}（部位：${p.pain_location}）`)
                      .join('；')}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {summary.fms.items.map((item) => {
                  const isScored = item.final_score !== null && item.final_score !== undefined;
                  const score = item.final_score ?? 0;
                  const pct = isScored ? (score / 3) * 100 : 0;
                  const barColor = !isScored
                    ? 'bg-slate-300'
                    : score === 0 || item.clearing_test_result === 'POSITIVE'
                    ? 'bg-rose-500'
                    : score === 3
                    ? 'bg-emerald-600'
                    : score === 2
                    ? 'bg-[#176C6B]'
                    : 'bg-amber-500';

                  return (
                    <div key={item.movement_code} className="studio-inset p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#0f2322]">{item.nameZh}</span>
                          {item.bilateral && (
                            <span className="text-xs text-[#647877]">
                              （左 {item.left_score ?? '-'} / 右 {item.right_score ?? '-'}）
                            </span>
                          )}
                          {item.is_asymmetric && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              左右不对称
                            </span>
                          )}
                          {item.clearing_test_result === 'POSITIVE' && (
                            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                              {item.clearingName}阳性
                            </span>
                          )}
                        </div>
                        <span className="tabular-nums text-sm font-extrabold text-[#0f2322]">
                          {isScored ? `${score} / 3 分` : '未评'}
                        </span>
                      </div>

                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${isScored ? Math.max(pct, 6) : 0}%` }} />
                      </div>

                      {(item.pain_location || item.notes) && (
                        <div className="mt-1.5 text-xs text-[#3a4b4a]">
                          {item.pain_location && <span className="mr-3 font-semibold text-rose-700">痛点：{item.pain_location}</span>}
                          {item.notes && <span>备注：{item.notes}</span>}
                        </div>
                      )}
                      {item.media_urls && item.media_urls.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {item.media_urls.map((url, idx) =>
                            /\.(mp4|webm)$/i.test(url) ? (
                              <video
                                key={url + idx}
                                src={url}
                                controls
                                className="h-20 w-32 rounded-lg border border-slate-200 bg-slate-900 object-cover"
                              />
                            ) : (
                              <img
                                key={url + idx}
                                src={url}
                                alt={`${item.nameZh}实拍`}
                                className="h-14 w-20 rounded-lg border border-slate-200 object-cover"
                              />
                            )
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {summary.linkedSfmaList.length > 0 && mode === 'coach' && onNavigate && (() => {
                const linked = summary.linkedSfmaList[0];
                const isDone = linked.status === 'COMPLETED';
                return (
                  <div className="no-print flex items-center justify-between rounded-xl border border-[#176C6B]/25 bg-[#176C6B]/8 p-3.5 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-[#0f2322]">
                      <Link2 className="h-4 w-4 text-[#176C6B]" />
                      {isDone ? '此 FMS 评估已关联后续 SFMA 疼痛深度拆解报告' : '此 FMS 评估已发起关联 SFMA 评估（进行中）'}
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(isDone ? `#/reports/${linked.id}` : `#/sfma/${linked.id}`)}
                      className="rounded-lg bg-[#176C6B] px-3 py-1.5 font-semibold text-white hover:bg-[#125655]"
                    >
                      {isDone ? '查看关联 SFMA 报告' : '继续关联 SFMA 评估'}
                    </button>
                  </div>
                );
              })()}
            </div>
          )}

          {/* SFMA Details */}
          {summary.sfma && (
            <div className="space-y-5">
              {summary.linkedFms && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#176C6B]/25 bg-[#176C6B]/8 p-3.5 text-xs text-[#0f2322]">
                  <div>
                    <span className="font-bold">联动来源 FMS：</span>
                    {summary.linkedFms.assessed_at.slice(0, 10)}（总分 {summary.linkedFms.total_score ?? '--'}/21），来源异常：
                    {summary.linkedFms.painItems.map((p) => p.nameZh).join('、') || '疼痛项转入'}
                  </div>
                  {mode === 'coach' && onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate(`#/reports/${summary.linkedFms?.id}`)}
                      className="no-print rounded-lg border border-[#176C6B]/25 bg-white px-2.5 py-1 font-semibold text-[#176C6B]"
                    >
                      查看源 FMS 报告
                    </button>
                  )}
                </div>
              )}

              <div className="space-y-3 print-break-inside-avoid">
                <h2 className="text-base font-bold text-[#0f2322]">
                  {summary.sfma.topTierItems.length < 15
                    ? `SFMA 专项顶层筛查矩阵（本次实测 ${summary.sfma.topTierItems.length} / 15 项）`
                    : 'SFMA 顶层 10 大模式筛查矩阵'}
                </h2>
                <div className={`grid grid-cols-2 gap-2.5 ${isMobileUi ? '' : 'sm:grid-cols-4'}`}>
                  {(['FN', 'FP', 'DN', 'DP'] as SfmaGrade[]).map((g) => (
                    <div key={g} className={`rounded-xl border p-3 text-center ${SFMA_GRADE_META[g].badgeClass}`}>
                      <div className="tabular-nums text-2xl font-extrabold">{summary.sfma?.counts[g] ?? 0}</div>
                      <div className="text-xs font-bold">{SFMA_GRADE_META[g].shortZh}</div>
                    </div>
                  ))}
                </div>

                <div className={`grid gap-2 ${isMobileUi ? 'grid-cols-1' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
                  {summary.sfma.topTierItems.map((item) => (
                    <div
                      key={`${item.pattern_code}:${item.side}`}
                      className="studio-inset space-y-1.5 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-[#0f2322]">{item.nameZh}</span>
                          <span className="ml-1 text-[#647877]">({item.sideLabel})</span>
                          {item.pain_location && <div className="text-[11px] text-rose-600">痛：{item.pain_location}</div>}
                        </div>
                        <span className={`shrink-0 rounded-md border px-2 py-0.5 font-bold ${SFMA_GRADE_META[item.grade].badgeClass}`}>
                          {item.grade}
                        </span>
                      </div>
                      {item.notes && <div className="text-[11px] text-[#3a4b4a]">备注：{item.notes}</div>}
                      {item.media_urls && item.media_urls.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {item.media_urls.map((url, idx) =>
                            /\.(mp4|webm)$/i.test(url) ? (
                              <video
                                key={url + idx}
                                src={url}
                                controls
                                className="h-16 w-24 rounded-md border border-slate-200 bg-slate-900 object-cover"
                              />
                            ) : (
                              <img
                                key={url + idx}
                                src={url}
                                alt={`${item.nameZh}实拍`}
                                className="h-12 w-16 rounded-md border border-slate-200 object-cover"
                              />
                            )
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h2 className="text-base font-bold text-[#0f2322]">Breakouts 拆解路径与根因定位</h2>
                {summary.sfma.breakouts.length === 0 ? (
                  <p className="text-xs text-[#647877]">本次未添加 Breakouts 拆解明细记录。</p>
                ) : (
                  <div className="space-y-3">
                    {summary.sfma.breakouts.map((b) => (
                      <div key={b.id} className="studio-inset p-4 print-break-inside-avoid">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-bold text-[#0f2322]">
                            {b.patternNameZh}（{b.sideLabel}）
                          </div>
                          <span
                            className={`rounded-lg border px-2.5 py-0.5 text-xs font-bold ${
                              ROOT_CAUSE_META[b.root_cause]?.badgeClass
                            }`}
                          >
                            {ROOT_CAUSE_META[b.root_cause]?.titleZh}
                          </span>
                        </div>
                        <div className="mt-1.5 text-xs font-semibold text-[#3a4b4a]">
                          定位目标部位：{b.target_region}
                        </div>
                        {b.decision_path.length > 0 && (
                          <div className="mt-2.5 space-y-1 border-l-2 border-[#176C6B]/40 pl-3 text-xs text-[#3a4b4a]">
                            {b.decision_path.map((step, i) => (
                              <div key={i}>
                                <span className="font-medium text-[#647877]">问{i + 1}：</span>
                                {step.question} → <strong className="text-[#176C6B]">{step.answer}</strong>
                              </div>
                            ))}
                          </div>
                        )}
                        {b.notes && <div className="mt-2 text-xs text-[#647877]">分析备注：{b.notes}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Retest Comparison */}
          {summary.retestComparison && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/55 p-5 print-break-inside-avoid">
              <div className="flex items-center gap-2 text-base font-bold text-emerald-950">
                <TrendingUp className="h-5 w-5 text-emerald-700" />
                历史复测对比（对比 {summary.retestComparison.previousAssessedAt.slice(0, 10)} 评估）
              </div>

              {summary.fms ? (
                <div className="mt-3 space-y-3">
                  <div className="tabular-nums flex flex-wrap gap-4 text-sm">
                    <div>
                      上次总分：<strong>{summary.retestComparison.previousTotalScore} 分</strong>
                    </div>
                    <div>
                      本次总分：<strong>{summary.fms.totalScore} 分</strong>
                    </div>
                    <div
                      className={`font-bold ${
                        summary.retestComparison.totalScoreDelta >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      净变化：
                      {summary.retestComparison.totalScoreDelta >= 0
                        ? `+${summary.retestComparison.totalScoreDelta}`
                        : summary.retestComparison.totalScoreDelta}{' '}
                      分
                    </div>
                    <div>
                      不对称项变化：
                      {summary.retestComparison.asymmetryDelta === 0
                        ? '无变化'
                        : summary.retestComparison.asymmetryDelta < 0
                        ? `减少 ${Math.abs(summary.retestComparison.asymmetryDelta)} 项`
                        : `增加 ${summary.retestComparison.asymmetryDelta} 项`}
                    </div>
                  </div>

                  <div className={`grid gap-2 ${isMobileUi ? 'grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-4'}`}>
                    {summary.retestComparison.itemDeltas.map((d: any) => (
                      <div key={d.movement_code} className="rounded-xl bg-white px-3 py-2 text-xs shadow-2xs">
                        <div className="font-semibold text-[#0f2322]">{d.nameZh.split('（')[0]}</div>
                        <div className="tabular-nums mt-1 flex items-center justify-between text-[#3a4b4a]">
                          <span>
                            {d.previousScore ?? '-'} → {d.currentScore ?? '-'}
                          </span>
                          {d.delta !== null && (
                            <span
                              className={`font-bold ${
                                d.delta > 0 ? 'text-emerald-600' : d.delta < 0 ? 'text-rose-600' : 'text-slate-400'
                              }`}
                            >
                              {d.delta > 0 ? `+${d.delta}` : d.delta === 0 ? '持平' : d.delta}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mt-2 space-y-1.5 text-xs text-[#3a4b4a]">
                  <div className="text-[11px] text-[#647877]">
                    {summary.retestComparison.comparedSlotCount > 0
                      ? `基于两次共同评估的 ${summary.retestComparison.comparedSlotCount} 个动作槽位交集对比：`
                      : '本次专项复测与上次评估暂无重叠动作槽位'}
                  </div>
                  {summary.retestComparison.comparedSlotCount > 0 && (
                    <div className="flex flex-wrap gap-4">
                      <span>
                        FN 正常项变化：
                        <strong>
                          {summary.retestComparison.fnDelta > 0
                            ? `+${summary.retestComparison.fnDelta}`
                            : summary.retestComparison.fnDelta}
                        </strong>
                      </span>
                      <span>
                        FP 痛但达标变化：
                        <strong>
                          {summary.retestComparison.fpDelta > 0
                            ? `+${summary.retestComparison.fpDelta}`
                            : summary.retestComparison.fpDelta ?? 0}
                        </strong>
                      </span>
                      <span>
                        DN 障碍项变化：
                        <strong>
                          {summary.retestComparison.dnDelta > 0
                            ? `+${summary.retestComparison.dnDelta}`
                            : summary.retestComparison.dnDelta}
                        </strong>
                      </span>
                      <span>
                        DP 痛限项变化：
                        <strong>
                          {summary.retestComparison.dpDelta > 0
                            ? `+${summary.retestComparison.dpDelta}`
                            : summary.retestComparison.dpDelta}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Recommendations */}
          <div className="space-y-3 print-break-inside-avoid">
            <h2 className="text-base font-bold text-[#0f2322]">优先纠正顺序与训练建议</h2>
            <div className="space-y-2.5">
              {recommendations.map((rec) => (
                <div key={rec.priority} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#176C6B] px-2 py-0.5 text-[11px] font-bold text-white">
                      {rec.level}
                    </span>
                    <span className="text-sm font-bold text-[#0f2322]">{rec.title}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#3a4b4a]">{rec.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {summary.overallNotes && (
            <div className="studio-inset p-4 text-xs text-[#3a4b4a]">
              <strong className="text-[#0f2322]">教练综合评语：</strong>
              {summary.overallNotes}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
