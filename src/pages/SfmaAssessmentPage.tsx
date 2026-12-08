import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  FileText,
  GitBranch,
  Link2,
  MapPin,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  ROOT_CAUSE_META,
  SFMA_GRADE_META,
  SFMA_PATTERN_MAP,
  SFMA_TOP_TIER_PATTERNS,
  SIDE_LABELS_ZH,
} from '../data/sfmaConfig';
import { SFMA_BREAKOUT_TREES, type BreakoutOption } from '../data/sfmaBreakoutTrees';
import { MovementIllustration, getMovementSampleImage } from '../components/MovementIllustration';
import { MediaUploadField } from '../components/MediaUploadField';
import { InteractiveBodyMap, mapTextToBodyZones } from '../components/InteractiveBodyMap';
import { SlidingSegmentedControl } from '../components/SlidingSegmentedControl';
import { usePhonePreview } from '../components/PhonePreviewShell';
import { togglePainLocationTag } from '../lib/bodyMapHelper';
import { appendPoseNote } from '../lib/poseMetrics';
import type {
  AssessmentDetail,
  BreakoutPathStep,
  SfmaGrade,
  SfmaPatternCode,
  SfmaRootCause,
  SfmaSide,
  SfmaTopTierRecord,
} from '../types';

interface Props {
  assessmentId: string;
  onNavigate: (hash: string) => void;
}

type TopTierSlotKey = `${SfmaPatternCode}:${SfmaSide}`;

interface LocalTopTierSlot extends Omit<SfmaTopTierRecord, 'grade'> {
  grade: SfmaGrade | null;
}

function buildTopTierMap(
  saved: SfmaTopTierRecord[] = [],
  suggestedPatterns: SfmaPatternCode[] = []
): Record<TopTierSlotKey, LocalTopTierSlot> {
  const byKey = new Map(saved.map((i) => [`${i.pattern_code}:${i.side}`, i]));
  const suggestedSet = new Set(suggestedPatterns);
  const map = {} as Record<TopTierSlotKey, LocalTopTierSlot>;
  for (const p of SFMA_TOP_TIER_PATTERNS) {
    for (const side of p.sides) {
      const key = `${p.code}:${side}` as TopTierSlotKey;
      const existing = byKey.get(key);
      map[key] = {
        pattern_code: p.code,
        side,
        grade: existing?.grade ?? null,
        pain_location: existing?.pain_location ?? '',
        needs_breakout: existing?.needs_breakout ?? false,
        suggested_from_fms: Boolean(existing?.suggested_from_fms || suggestedSet.has(p.code)),
        media_urls: existing?.media_urls ?? [],
        notes: existing?.notes ?? '',
      };
    }
  }
  return map;
}

export const SfmaAssessmentPage: React.FC<Props> = ({ assessmentId, onNavigate }) => {
  const { isMobileUi } = usePhonePreview();
  const [assessment, setAssessment] = useState<AssessmentDetail | null>(null);
  const [topMap, setTopMap] = useState<Record<TopTierSlotKey, LocalTopTierSlot>>(() => buildTopTierMap());
  const [overallNotes, setOverallNotes] = useState('');
  const [activeTab, setActiveTab] = useState<'TOP_TIER' | 'BREAKOUTS'>('TOP_TIER');
  const [viewMode, setViewMode] = useState<'FOCUSED' | 'ALL'>('ALL');
  const [openPickerSlot, setOpenPickerSlot] = useState<TopTierSlotKey | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [saving, setSaving] = useState(false);

  // Interactive Breakout Engine state
  const [selectedQueueKey, setSelectedQueueKey] = useState<TopTierSlotKey | null>(null);
  const [currentNodeId, setCurrentNodeId] = useState<string>('');
  const [pathSteps, setPathSteps] = useState<BreakoutPathStep[]>([]);
  const [conclusion, setConclusion] = useState<{
    rootCause: SfmaRootCause;
    defaultTargetRegion: string;
    summary: string;
  } | null>(null);
  const [targetRegion, setTargetRegion] = useState('');
  const [breakoutNotes, setBreakoutNotes] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        setLoadError('');
        const res = await api.getAssessment(assessmentId);
        if (cancelled) return;
        setAssessment(res.assessment);
        const builtMap = buildTopTierMap(
          res.assessment.sfma_top_tier_items,
          res.assessment.suggested_patterns || []
        );
        setTopMap(builtMap);
        const builtSlots = Object.values(builtMap);
        const hasSuggested = builtSlots.some((s) => s.suggested_from_fms);
        const allEvaluated = builtSlots.every((s) => s.grade !== null);
        setViewMode(res.assessment.triggered_by_assessment_id && hasSuggested && !allEvaluated ? 'FOCUSED' : 'ALL');
        setOverallNotes(res.assessment.overall_notes || '');
      } catch (err: any) {
        if (!cancelled) setLoadError(err?.message || '加载 SFMA 评估失败');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [assessmentId]);

  const allSlots = useMemo(() => Object.values(topMap), [topMap]);

  const gradeCounts = useMemo(() => {
    const counts: Record<SfmaGrade, number> = { FN: 0, FP: 0, DN: 0, DP: 0 };
    for (const s of allSlots) {
      if (s.grade) counts[s.grade] += 1;
    }
    return counts;
  }, [allSlots]);

  const evaluatedCount = useMemo(() => allSlots.filter((s) => s.grade !== null).length, [allSlots]);

  const suggestedPatternCount = useMemo(
    () =>
      SFMA_TOP_TIER_PATTERNS.filter((p) => p.sides.some((side) => topMap[`${p.code}:${side}`]?.suggested_from_fms))
        .length,
    [topMap]
  );

  const visiblePatterns = useMemo(() => {
    if (viewMode === 'ALL' || suggestedPatternCount === 0) return SFMA_TOP_TIER_PATTERNS;
    return SFMA_TOP_TIER_PATTERNS.filter((p) => {
      const slots = p.sides.map((side) => topMap[`${p.code}:${side}`]);
      return slots.some((s) => s.suggested_from_fms || s.grade !== null);
    });
  }, [viewMode, suggestedPatternCount, topMap]);

  const visibleUnassessedCount = useMemo(
    () =>
      visiblePatterns.reduce(
        (acc, p) => acc + p.sides.filter((side) => topMap[`${p.code}:${side}`]?.grade === null).length,
        0
      ),
    [visiblePatterns, topMap]
  );

  const breakoutQueue = useMemo(() => {
    return allSlots
      .filter((s): s is SfmaTopTierRecord => s.grade === 'DN' || s.grade === 'DP')
      .sort((a, b) => {
        if (a.grade !== b.grade) return a.grade === 'DN' ? -1 : 1;
        return (SFMA_PATTERN_MAP[a.pattern_code]?.order ?? 99) - (SFMA_PATTERN_MAP[b.pattern_code]?.order ?? 99);
      });
  }, [allSlots]);

  const fpList = useMemo(() => allSlots.filter((s) => s.grade === 'FP'), [allSlots]);

  const breakoutRecordMap = useMemo(() => {
    const map = new Map<string, NonNullable<AssessmentDetail['sfma_breakouts']>[number]>();
    for (const r of assessment?.sfma_breakouts || []) {
      map.set(`${r.pattern_code}:${r.side}`, r);
    }
    return map;
  }, [assessment]);

  const startBreakoutForKey = (key: TopTierSlotKey) => {
    const [patternCode] = key.split(':') as [SfmaPatternCode, SfmaSide];
    const tree = SFMA_BREAKOUT_TREES[patternCode];
    setSelectedQueueKey(key);
    setCurrentNodeId(tree.rootNodeId);
    setPathSteps([]);
    setConclusion(null);
    setTargetRegion('');
    setBreakoutNotes('');
  };

  useEffect(() => {
    if (activeTab !== 'BREAKOUTS') return;
    if (breakoutQueue.length === 0) {
      if (selectedQueueKey !== null) setSelectedQueueKey(null);
      return;
    }
    const stillValid = selectedQueueKey && breakoutQueue.some((q) => `${q.pattern_code}:${q.side}` === selectedQueueKey);
    if (!stillValid) {
      const first = breakoutQueue[0];
      startBreakoutForKey(`${first.pattern_code}:${first.side}`);
    }
  }, [activeTab, breakoutQueue, selectedQueueKey]);

  const updateSlot = (patternCode: SfmaPatternCode, side: SfmaSide, patch: Partial<LocalTopTierSlot>) => {
    setActionError('');
    const key = `${patternCode}:${side}` as TopTierSlotKey;
    setTopMap((prev) => {
      const nextSlot = { ...prev[key], ...patch };
      if (nextSlot.grade !== 'FP' && nextSlot.grade !== 'DP') {
        nextSlot.pain_location = '';
      }
      return { ...prev, [key]: nextSlot };
    });
  };

  const handleMarkVisibleFn = () => {
    setActionError('');
    setTopMap((prev) => {
      const next = { ...prev };
      for (const p of visiblePatterns) {
        for (const side of p.sides) {
          const k = `${p.code}:${side}` as TopTierSlotKey;
          if (next[k].grade === null) {
            next[k] = { ...next[k], grade: 'FN', needs_breakout: false, pain_location: '' };
          }
        }
      }
      return next;
    });
    setActionNotice('已将当前视图中的未测项目快速标为 FN（正常无痛）');
  };

  const handleSaveTopTier = async (goToBreakouts = false) => {
    setSaving(true);
    setActionError('');
    setActionNotice('');
    try {
      const res = await api.saveSfmaTopTier(assessmentId, {
        items: Object.values(topMap),
        overall_notes: overallNotes,
      });
      setAssessment(res.assessment);
      setActionNotice(goToBreakouts ? '顶层筛查已保存，已切换至 Breakouts 拆解引擎' : '顶层筛查已暂存');
      if (goToBreakouts) {
        setActiveTab('BREAKOUTS');
      }
    } catch (err: any) {
      setActionError(err?.message || '保存顶层筛查失败');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectOption = (question: string, phaseTag: string, opt: BreakoutOption) => {
    const nextSteps = [...pathSteps, { question, answer: opt.label, contextTag: phaseTag }];
    setPathSteps(nextSteps);
    if (opt.conclusion) {
      setConclusion(opt.conclusion);
      setTargetRegion(opt.conclusion.defaultTargetRegion);
    } else if (opt.nextNodeId) {
      setCurrentNodeId(opt.nextNodeId);
    }
  };

  const handleStepBack = () => {
    if (!selectedQueueKey || pathSteps.length === 0) return;
    const [patternCode] = selectedQueueKey.split(':') as [SfmaPatternCode, SfmaSide];
    const tree = SFMA_BREAKOUT_TREES[patternCode];
    const trimmed = pathSteps.slice(0, -1);

    let nodeId = tree.rootNodeId;
    for (const step of trimmed) {
      const node = tree.nodes[nodeId];
      const matchedOpt = node?.options.find((o) => o.label === step.answer);
      if (matchedOpt?.nextNodeId) {
        nodeId = matchedOpt.nextNodeId;
      }
    }
    setPathSteps(trimmed);
    setConclusion(null);
    setCurrentNodeId(nodeId);
  };

  const handleSaveBreakout = async () => {
    if (!selectedQueueKey || !conclusion) return;
    const [patternCode, side] = selectedQueueKey.split(':') as [SfmaPatternCode, SfmaSide];
    setSaving(true);
    setActionError('');
    setActionNotice('');
    try {
      await api.saveSfmaTopTier(assessmentId, { items: Object.values(topMap), overall_notes: overallNotes });
      const res = await api.saveSfmaBreakout(assessmentId, {
        pattern_code: patternCode,
        side,
        decision_path: pathSteps,
        root_cause: conclusion.rootCause,
        target_region: targetRegion.trim() || conclusion.defaultTargetRegion,
        notes: breakoutNotes.trim() || conclusion.summary,
      });
      setAssessment(res.assessment);
      const updatedRecordKeys = new Set(
        (res.assessment.sfma_breakouts || []).map((b) => `${b.pattern_code}:${b.side}`)
      );
      const nextUnresolved = breakoutQueue.find((q) => !updatedRecordKeys.has(`${q.pattern_code}:${q.side}`));
      if (nextUnresolved) {
        startBreakoutForKey(`${nextUnresolved.pattern_code}:${nextUnresolved.side}`);
        setActionNotice('已保存拆解结论，已自动切换至下一项待拆解模式');
      } else {
        setActionNotice('当前项拆解结论已保存！队列中所有待拆项均已完成，可点击右上角生成综合报告。');
      }
    } catch (err: any) {
      setActionError(err?.message || '保存拆解记录失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBreakout = async (recordId: string) => {
    setActionError('');
    try {
      const res = await api.deleteSfmaBreakout(assessmentId, recordId);
      setAssessment(res.assessment);
      setActionNotice('已删除拆解记录');
    } catch (err: any) {
      setActionError(err?.message || '删除失败');
    }
  };

  const handleCompleteReport = async () => {
    if (evaluatedCount === 0) {
      setActionError('请至少评估 1 项 SFMA 顶层模式后再生成报告');
      return;
    }
    setSaving(true);
    setActionError('');
    try {
      await api.saveSfmaTopTier(assessmentId, {
        items: Object.values(topMap),
        overall_notes: overallNotes,
      });
      await api.completeAssessment(assessmentId, overallNotes);
      onNavigate(`#/reports/${assessmentId}`);
    } catch (err: any) {
      setActionError(err?.message || '完成评估失败');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 text-center text-sm text-[#647877]">
        正在加载 SFMA 评估工作台...
      </div>
    );
  }

  if (loadError || !assessment) {
    return (
      <div className="mx-auto max-w-7xl space-y-3 px-4 py-10">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {loadError || '找不到该 SFMA 评估记录'}
        </div>
        <button
          type="button"
          onClick={() => onNavigate('#/')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#3a4b4a]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回工作台
        </button>
      </div>
    );
  }

  const activePatternCode = selectedQueueKey ? (selectedQueueKey.split(':')[0] as SfmaPatternCode) : null;
  const activeSide = selectedQueueKey ? (selectedQueueKey.split(':')[1] as SfmaSide) : null;
  const activeTree = activePatternCode ? SFMA_BREAKOUT_TREES[activePatternCode] : null;
  const activeNode = activeTree && currentNodeId ? activeTree.nodes[currentNodeId] : null;

  return (
    <div className={`mx-auto max-w-7xl space-y-4 ${isMobileUi ? 'p-4' : 'space-y-5 p-4 sm:p-6'}`}>
      {/* Header */}
      <div className={`flex flex-col justify-between gap-3 ${isMobileUi ? '' : 'sm:flex-row sm:items-center'}`}>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate(`#/members/${assessment.member_id}`)}
            className="pressable inline-flex items-center gap-1 rounded-xl border border-[#102626]/10 bg-[#fafdfc] px-3 py-1.5 text-xs font-semibold text-[#3a4b4a] hover:bg-[#f1f5f4]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回档案
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#C4633F]/14 px-2 py-0.5 text-[11px] font-bold text-[#a84b2c]">SFMA 评估</span>
              <h1 className={`truncate font-bold text-[#0f2322] ${isMobileUi ? 'text-base' : 'text-lg'}`}>
                {assessment.member?.name} 选择性动作评估
              </h1>
            </div>
            <div className="tabular-nums mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#647877]">
              <span className="font-semibold text-[#0f2322]">
                已评 {evaluatedCount}/{allSlots.length} 项
              </span>
              <span>· FN {gradeCounts.FN}</span>
              <span className="text-amber-700">· FP {gradeCounts.FP}</span>
              <span className="font-semibold text-[#176C6B]">· DN {gradeCounts.DN}（待拆）</span>
              <span className="font-semibold text-rose-700">· DP {gradeCounts.DP}（痛限）</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleSaveTopTier(false)}
            disabled={saving}
            className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#102626]/12 bg-[#fafdfc] px-3.5 py-2 text-xs font-semibold text-[#3a4b4a] hover:bg-[#f1f5f4]"
          >
            <Save className="h-3.5 w-3.5" />
            暂存
          </button>
          <button
            type="button"
            onClick={handleCompleteReport}
            disabled={saving}
            className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#176C6B] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#125655]"
          >
            <FileText className="h-3.5 w-3.5" />
            完成并生成报告
          </button>
        </div>
      </div>

      {/* Linked FMS Context Banner */}
      {assessment.triggered_by_assessment && (
        <div className={`flex flex-col justify-between gap-3 rounded-2xl border border-[#176C6B]/25 bg-[#176C6B]/8 p-4 ${isMobileUi ? '' : 'sm:flex-row sm:items-center'}`}>
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0f2322]">
              <Link2 className="h-4 w-4 text-[#176C6B]" />
              由 FMS 评估（{assessment.triggered_by_assessment.assessed_at.slice(0, 10)} · 总分{' '}
              {assessment.triggered_by_assessment.total_score ?? '--'}/21）关联转入
            </div>
            <div className="text-xs text-[#3a4b4a]">
              来源异常/疼痛动作：
              {assessment.triggered_by_assessment.painItems.length > 0
                ? assessment.triggered_by_assessment.painItems
                    .map((p) => `${p.nameZh}${p.pain_location ? `（${p.pain_location}）` : ''}`)
                    .join('、')
                : '已标注为重点关注模式'}
              。下方带有“FMS 关联建议”标签的顶层模式建议优先评测。
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(`#/reports/${assessment.triggered_by_assessment?.id}`)}
            className="shrink-0 rounded-xl border border-[#176C6B]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#176C6B] hover:bg-[#f1f5f4]"
          >
            查看来源 FMS 报告
          </button>
        </div>
      )}

      {/* Mode Tabs */}
      {actionError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      )}
      {actionNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {actionNotice}
        </div>
      )}

      <div className="flex gap-2 border-b border-[#102626]/10 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('TOP_TIER')}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeTab === 'TOP_TIER' ? 'bg-[#176C6B] text-white shadow-xs' : 'bg-white text-[#3a4b4a] hover:bg-[#f1f5f4]'
          }`}
        >
          {viewMode === 'FOCUSED' && suggestedPatternCount > 0
            ? `1. 专项筛查（${visiblePatterns.length}/10 项）`
            : '1. 顶层筛查（10 大模式）'}
        </button>
        <button
          type="button"
          onClick={() => handleSaveTopTier(true)}
          disabled={saving}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${
            activeTab === 'BREAKOUTS'
              ? 'bg-[#176C6B] text-white shadow-xs'
              : 'bg-white text-[#3a4b4a] hover:bg-[#f1f5f4]'
          }`}
        >
          <GitBranch className="h-4 w-4" />
          2. Breakouts 拆解引擎
          {breakoutQueue.length > 0 && (
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                activeTab === 'BREAKOUTS' ? 'bg-white/20 text-white' : 'bg-[#176C6B]/14 text-[#176C6B]'
              }`}
            >
              {breakoutQueue.length} 项待拆
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: TOP-TIER SCREENING */}
      {activeTab === 'TOP_TIER' && (
        <div className="space-y-5">
          <div className={`grid grid-cols-2 gap-2.5 ${isMobileUi ? '' : 'lg:grid-cols-4'}`}>
            {(['FN', 'FP', 'DN', 'DP'] as SfmaGrade[]).map((g) => (
              <div key={g} className={`rounded-xl border p-3 ${SFMA_GRADE_META[g].badgeClass}`}>
                <div className="text-xs font-bold">{SFMA_GRADE_META[g].labelZh}</div>
                <div className="mt-1 text-[11px] opacity-90">{SFMA_GRADE_META[g].descZh}</div>
              </div>
            ))}
          </div>

          <div className={`studio-card flex flex-col justify-between gap-3 p-4 ${isMobileUi ? '' : 'sm:flex-row sm:items-center'}`}>
            <div className="space-y-1">
              {suggestedPatternCount > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <SlidingSegmentedControl
                    size="sm"
                    value={viewMode}
                    onChange={(val) => setViewMode(val as 'FOCUSED' | 'ALL')}
                    options={[
                      { value: 'FOCUSED', label: `仅看关联专项 (${suggestedPatternCount}项)` },
                      { value: 'ALL', label: '展开全部 10 大模式' },
                    ]}
                  />
                </div>
              ) : (
                <div className="text-xs font-bold text-[#0f2322]">顶层模式筛选（可按需重点评测，未测项不计入报告）</div>
              )}
              <p className="text-xs text-[#647877]">
                {viewMode === 'FOCUSED' && suggestedPatternCount > 0
                  ? '当前聚焦 FMS 关联专项模式，如需顺带排查颈椎/胸椎等相邻部位，可点击展开全部 10 大模式；未测项不会计入报告。'
                  : '仅完成评估并选定 FN/FP/DN/DP 的模式会计入报告；再次点击已选评级可恢复为“未测”。'}
              </p>
            </div>

            {visibleUnassessedCount > 0 && (
              <button
                type="button"
                onClick={handleMarkVisibleFn}
                className="pressable shrink-0 rounded-xl border border-[#176C6B]/25 bg-[#176C6B]/8 px-3.5 py-2 text-xs font-semibold text-[#176C6B] hover:bg-[#176C6B]/14"
              >
                当前视图未测项一键标 FN
              </button>
            )}
          </div>

          <div className={`grid gap-4 ${isMobileUi ? 'grid-cols-1' : 'md:grid-cols-2'}`}>
            {visiblePatterns.map((pattern) => {
              const slots = pattern.sides.map((side) => topMap[`${pattern.code}:${side}`]);
              const isSuggested = slots.some((s) => s.suggested_from_fms);

              return (
                <div
                  key={pattern.code}
                  className={`studio-card p-5 ${
                    isSuggested ? 'border-[#176C6B] ring-1 ring-[#176C6B]/20' : ''
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#176C6B]">模式 {pattern.order}</span>
                      {isSuggested && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#176C6B]/14 px-2 py-0.5 text-[10px] font-bold text-[#176C6B]">
                          <Sparkles className="h-3 w-3" />
                          FMS 关联建议
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 text-base font-bold text-[#0f2322]">{pattern.titleZh}</h3>
                    <p className="text-xs text-[#647877]">{pattern.subtitleZh}</p>
                  </div>

                  <div className={`mt-3 grid gap-3 ${isMobileUi ? 'grid-cols-1' : 'sm:grid-cols-5'}`}>
                    <div className={isMobileUi ? '' : 'sm:col-span-2'}>
                      <MovementIllustration code={pattern.code} compact />
                    </div>
                    <div className={`space-y-1.5 text-xs text-[#3a4b4a] ${isMobileUi ? '' : 'sm:col-span-3'}`}>
                      <div className="font-bold text-[#0f2322]">FN 达标标准：</div>
                      <p className="leading-relaxed">{pattern.fnCriteria}</p>
                      <div className="pt-1 font-bold text-[#0f2322]">测试引导：</div>
                      <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-[#647877]">
                        {pattern.cues.map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
                    {slots.map((slot) => {
                      const slotKey = `${pattern.code}:${slot.side}` as TopTierSlotKey;
                      const needsPainText = slot.grade === 'FP' || slot.grade === 'DP';
                      const pickerOpen = openPickerSlot === slotKey;
                      return (
                        <div key={slot.side} className="studio-inset space-y-2 p-3">
                          <div className={`flex flex-col justify-between gap-2 ${isMobileUi ? '' : 'sm:flex-row sm:items-center'}`}>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-[#0f2322]">{SIDE_LABELS_ZH[slot.side]}</span>
                              {slot.grade === null && (
                                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                  未测
                                </span>
                              )}
                            </div>
                            <div className="grid grid-cols-4 gap-1.5">
                              {(['FN', 'FP', 'DN', 'DP'] as SfmaGrade[]).map((g) => {
                                const isSelected = slot.grade === g;
                                return (
                                  <button
                                    key={g}
                                    type="button"
                                    onClick={() =>
                                      updateSlot(pattern.code, slot.side, {
                                        grade: isSelected ? null : g,
                                        needs_breakout: !isSelected && (g === 'DN' || g === 'DP'),
                                      })
                                    }
                                    className={`pressable min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                                      isSelected
                                        ? SFMA_GRADE_META[g].activeClass
                                        : 'border-slate-200 bg-white text-[#3a4b4a] hover:bg-slate-100'
                                    }`}
                                  >
                                    {g}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {needsPainText && (
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {pattern.painSuggestions.map((tag) => {
                                  const active = slot.pain_location.split('、').includes(tag);
                                  return (
                                    <button
                                      key={tag}
                                      type="button"
                                      onClick={() =>
                                        updateSlot(pattern.code, slot.side, {
                                          pain_location: togglePainLocationTag(slot.pain_location, tag),
                                        })
                                      }
                                      className={`rounded border px-2 py-0.5 text-[11px] ${
                                        active
                                          ? 'border-rose-500 bg-rose-600 text-white'
                                          : 'border-rose-200 bg-white text-rose-700'
                                      }`}
                                    >
                                      {tag}
                                    </button>
                                  );
                                })}
                                <button
                                  type="button"
                                  onClick={() => setOpenPickerSlot(pickerOpen ? null : slotKey)}
                                  className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-700"
                                >
                                  <MapPin className="h-3 w-3" />
                                  {pickerOpen ? '收起人体图' : '人体图点选'}
                                </button>
                              </div>
                              {pickerOpen && (
                                <div className="rounded-xl bg-white p-2.5">
                                  <InteractiveBodyMap
                                    mode="picker"
                                    selectedZones={mapTextToBodyZones(slot.pain_location)}
                                    onToggleZone={(_id, labelZh) =>
                                      updateSlot(pattern.code, slot.side, {
                                        pain_location: togglePainLocationTag(slot.pain_location, labelZh),
                                      })
                                    }
                                    compact
                                  />
                                </div>
                              )}
                              <input
                                type="text"
                                value={slot.pain_location}
                                onChange={(e) => updateSlot(pattern.code, slot.side, { pain_location: e.target.value })}
                                placeholder="填写具体疼痛位置..."
                                className="w-full rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs outline-none focus:border-rose-500"
                              />
                            </div>
                          )}

                          {slot.grade !== null ? (
                            <div className="space-y-2.5">
                              <MediaUploadField
                                urls={slot.media_urls}
                                onChange={(media_urls) => updateSlot(pattern.code, slot.side, { media_urls })}
                                movementCode={pattern.code}
                                movementTitle={pattern.titleZh}
                                sampleImageUrl={getMovementSampleImage(pattern.code)}
                                onAppendNote={(summary) =>
                                  updateSlot(pattern.code, slot.side, {
                                    notes: appendPoseNote(slot.notes, summary),
                                  })
                                }
                              />
                              <div>
                                <label className="mb-1 block text-[11px] font-medium text-[#647877]">
                                  动作观察与 AI 测量备注
                                </label>
                                <textarea
                                  rows={2}
                                  value={slot.notes}
                                  onChange={(e) => updateSlot(pattern.code, slot.side, { notes: e.target.value })}
                                  placeholder="可补充动作代偿观察或由 AI 骨骼分析自动追加角度摘要..."
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#0f2322] outline-none focus:border-[#176C6B]"
                                />
                              </div>
                            </div>
                          ) : (
                            <div className="text-[11px] text-[#647877]">先选定评级后即可上传该项实拍影像</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className={`studio-card flex flex-col justify-between gap-4 p-5 ${isMobileUi ? '' : 'sm:flex-row sm:items-center'}`}>
            <div className="flex-1">
              <label className="mb-1 block text-xs font-semibold text-[#3a4b4a]">SFMA 整体评估备注</label>
              <input
                type="text"
                value={overallNotes}
                onChange={(e) => setOverallNotes(e.target.value)}
                placeholder="记录顶层筛查总体观察结论..."
                className="w-full rounded-xl border border-slate-200 bg-[#f1f5f4] px-3 py-2 text-sm outline-none focus:border-[#176C6B] focus:bg-white"
              />
            </div>
            <button
              type="button"
              onClick={() => handleSaveTopTier(true)}
              disabled={saving}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#176C6B] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#125655]"
            >
              保存顶层筛查并进入 Breakouts 拆解
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: BREAKOUT DECISION ENGINE */}
      {activeTab === 'BREAKOUTS' && (
        <div className={`grid gap-5 ${isMobileUi ? 'grid-cols-1' : 'gap-6 lg:grid-cols-12'}`}>
          <div className={isMobileUi ? 'space-y-4' : 'space-y-4 lg:col-span-4'}>
            <div className="studio-card p-4">
              <h2 className="text-sm font-bold text-[#0f2322]">待拆解队列（DN 优先 → DP）</h2>
              <p className="mt-1 text-xs text-[#647877]">
                临床原则：优先拆解无痛功能障碍（DN），再温和排查疼痛项（DP）。
              </p>

              {breakoutQueue.length === 0 ? (
                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800">
                  当前没有标记为 DN 或 DP 的模式！如果存在 FP 项请结合疼痛提示处理，否则可直接点击上方“完成评估并生成综合报告”。
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  {breakoutQueue.map((item) => {
                    const key = `${item.pattern_code}:${item.side}` as TopTierSlotKey;
                    const active = selectedQueueKey === key;
                    const savedRecord = breakoutRecordMap.get(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => startBreakoutForKey(key)}
                        className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                          active
                            ? 'border-[#176C6B] bg-[#176C6B]/8 ring-1 ring-[#176C6B]/20'
                            : 'border-slate-200 bg-white hover:bg-[#f1f5f4]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                item.grade === 'DN' ? 'bg-sky-100 text-sky-800' : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {item.grade}
                            </span>
                            <span className="text-sm font-bold text-[#0f2322]">
                              {SFMA_PATTERN_MAP[item.pattern_code]?.titleZh}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-[#647877]">
                            {SIDE_LABELS_ZH[item.side]}
                            {item.pain_location ? ` · 痛点：${item.pain_location}` : ''}
                          </div>
                          {savedRecord && (
                            <div className="mt-1 inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              <CheckCircle2 className="h-3 w-3" />
                              已定因：{ROOT_CAUSE_META[savedRecord.root_cause]?.shortZh}
                            </div>
                          )}
                        </div>
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </button>
                    );
                  })}
                </div>
              )}

              {fpList.length > 0 && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/75 p-3 text-xs text-amber-900">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    另有 {fpList.length} 项标记为 FP（功能正常但痛）
                  </div>
                  <div className="mt-1 text-[11px]">
                    {fpList
                      .map((f) => `${SFMA_PATTERN_MAP[f.pattern_code]?.titleZh}(${SIDE_LABELS_ZH[f.side]})`)
                      .join('、')}
                    。FP 模式将在报告中列为第一顺位疼痛管理项。
                  </div>
                </div>
              )}
            </div>

            {(assessment.sfma_breakouts?.length ?? 0) > 0 && (
              <div className="studio-card p-4">
                <h3 className="text-xs font-bold text-[#0f2322]">已保存拆解归因 ({assessment.sfma_breakouts?.length})</h3>
                <div className="mt-2.5 space-y-2">
                  {assessment.sfma_breakouts?.map((rec) => (
                    <div key={rec.id} className="studio-inset p-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-[#0f2322]">
                            {rec.patternNameZh}（{rec.sideLabel}）
                          </div>
                          <span
                            className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                              ROOT_CAUSE_META[rec.root_cause]?.badgeClass
                            }`}
                          >
                            {ROOT_CAUSE_META[rec.root_cause]?.shortZh}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteBreakout(rec.id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="删除记录"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-1.5 text-[#3a4b4a]">部位：{rec.target_region}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className={isMobileUi ? '' : 'lg:col-span-8'}>
            {!selectedQueueKey || !activePatternCode || !activeTree ? (
              <div className="studio-card border-dashed p-12 text-center text-sm text-[#647877]">
                请从左侧待拆解队列选择一项动作开始交互式拆解，或返回顶层筛查标记 DN/DP 模式。
              </div>
            ) : (
              <div className="studio-card space-y-5 p-6">
                <div className={`flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 ${isMobileUi ? '' : 'sm:flex-row sm:items-center'}`}>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#176C6B]/14 px-2 py-0.5 text-xs font-bold text-[#176C6B]">
                        {SIDE_LABELS_ZH[activeSide!]}
                      </span>
                      <h2 className="text-xl font-bold text-[#0f2322]">
                        {SFMA_PATTERN_MAP[activePatternCode]?.titleZh} · Breakouts 拆解流程
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-[#647877]">
                      按“承重 → 非承重、主动 → 被动、多关节 → 单关节”顺次问答，系统自动定位根因。
                    </p>
                  </div>

                  <div className="flex gap-2">
                    {pathSteps.length > 0 && (
                      <button
                        type="button"
                        onClick={handleStepBack}
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-[#3a4b4a] hover:bg-[#f1f5f4]"
                      >
                        上一步
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startBreakoutForKey(selectedQueueKey)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-[#3a4b4a] hover:bg-[#f1f5f4]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      重新拆解
                    </button>
                  </div>
                </div>

                <div className={`grid gap-4 ${isMobileUi ? 'grid-cols-1' : 'sm:grid-cols-3'}`}>
                  <div>
                    <MovementIllustration code={activePatternCode} compact />
                  </div>
                  <div className={isMobileUi ? '' : 'sm:col-span-2'}>
                    <div className="text-xs font-bold text-[#3a4b4a]">当前拆解路径轨迹</div>
                    {pathSteps.length === 0 ? (
                      <div className="mt-2 rounded-xl border border-dashed border-slate-200 bg-[#f1f5f4] p-3 text-xs text-[#647877]">
                        尚未选择步骤，请按下方第一步引导开始测试。
                      </div>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {pathSteps.map((st, idx) => (
                          <div key={idx} className="studio-inset px-3 py-2 text-xs">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#176C6B]">
                              <span>步骤 {idx + 1}</span>
                              {st.contextTag && <span>· {st.contextTag}</span>}
                            </div>
                            <div className="mt-0.5 text-[#3a4b4a]">{st.question}</div>
                            <div className="mt-1 font-bold text-[#0f2322]">结论选择：{st.answer}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {!conclusion && activeNode ? (
                  <div className="space-y-4 rounded-2xl border border-[#176C6B]/25 bg-[#176C6B]/6 p-5">
                    <div>
                      <span className="inline-block rounded-md bg-[#176C6B] px-2.5 py-0.5 text-xs font-semibold text-white">
                        {activeNode.phaseTag}
                      </span>
                      <h3 className="mt-2.5 text-lg font-bold text-[#0f2322]">{activeNode.question}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#3a4b4a]">{activeNode.instruction}</p>
                    </div>

                    <div className="space-y-2.5">
                      {activeNode.options.map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => handleSelectOption(activeNode.question, activeNode.phaseTag, opt)}
                          className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition hover:border-[#176C6B] hover:bg-[#f1f5f4]"
                        >
                          <div>
                            <div className="text-sm font-bold text-[#0f2322]">{opt.label}</div>
                            {opt.hint && <div className="mt-0.5 text-xs text-[#647877]">{opt.hint}</div>}
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-[#176C6B]" />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : conclusion ? (
                  <div className="space-y-4 rounded-2xl border border-emerald-200 bg-gradient-to-br from-white to-emerald-50/45 p-5">
                    <div>
                      <div className="text-xs font-semibold text-[#647877]">系统自动归因诊断</div>
                      <div className="mt-1 flex items-center gap-2">
                        <span
                          className={`rounded-lg border px-3 py-1 text-sm font-bold ${
                            ROOT_CAUSE_META[conclusion.rootCause].badgeClass
                          }`}
                        >
                          {ROOT_CAUSE_META[conclusion.rootCause].titleZh}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-[#3a4b4a]">{conclusion.summary}</p>

                    <div className="space-y-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#3a4b4a]">定位受限部位 / 目标区域 *</label>
                        <input
                          type="text"
                          value={targetRegion}
                          onChange={(e) => setTargetRegion(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0f2322] outline-none focus:border-[#176C6B]"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#3a4b4a]">教练补充拆解说明（可选）</label>
                        <textarea
                          rows={2}
                          value={breakoutNotes}
                          onChange={(e) => setBreakoutNotes(e.target.value)}
                          placeholder={conclusion.summary}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#176C6B]"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleSaveBreakout}
                        disabled={saving}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#176C6B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#125655]"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {saving ? '保存中...' : '保存此项拆解结论'}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
