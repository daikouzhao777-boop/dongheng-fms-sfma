import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Info,
  Layers,
  MapPin,
  Save,
  Sparkles,
} from 'lucide-react';
import { api } from '../lib/api';
import { FMS_MOVEMENTS, FMS_MOVEMENT_MAP } from '../data/fmsConfig';
import { SFMA_PATTERN_MAP } from '../data/sfmaConfig';
import { MovementIllustration, getMovementSampleImage } from '../components/MovementIllustration';
import { MediaUploadField } from '../components/MediaUploadField';
import { FmsRadarChart } from '../components/FmsRadarChart';
import { InteractiveBodyMap, mapTextToBodyZones, type BodyZoneId } from '../components/InteractiveBodyMap';
import { SlidingSegmentedControl } from '../components/SlidingSegmentedControl';
import { usePhonePreview } from '../components/PhonePreviewShell';
import { buildMemberBodyHotspots, togglePainLocationTag } from '../lib/bodyMapHelper';
import { appendPoseNote } from '../lib/poseMetrics';
import type { AssessmentDetail, FmsItemRecord, FmsMovementCode, SfmaPatternCode } from '../types';

interface Props {
  assessmentId: string;
  onNavigate: (hash: string) => void;
}

type LocalItemMap = Record<FmsMovementCode, FmsItemRecord>;

function createInitialMap(savedItems: FmsItemRecord[] = []): LocalItemMap {
  const byCode = new Map(savedItems.map((i) => [i.movement_code, i]));
  const result = {} as LocalItemMap;
  for (const cfg of FMS_MOVEMENTS) {
    const existing = byCode.get(cfg.code);
    result[cfg.code] = {
      movement_code: cfg.code,
      left_score: existing?.left_score ?? null,
      right_score: existing?.right_score ?? null,
      final_score: existing?.final_score ?? null,
      is_asymmetric: existing?.is_asymmetric ?? false,
      clearing_test_result: existing?.clearing_test_result ?? 'NA',
      pain_location: existing?.pain_location ?? '',
      media_urls: existing?.media_urls ?? [],
      notes: existing?.notes ?? '',
    };
  }
  return result;
}

function calculateFinal(item: FmsItemRecord, bilateral: boolean, hasClearing: boolean) {
  const clearingPositive = hasClearing && item.clearing_test_result === 'POSITIVE';
  if (bilateral) {
    const l = item.left_score;
    const r = item.right_score;
    if (clearingPositive || l === 0 || r === 0) {
      return { final: 0, asymmetric: l !== null && r !== null ? l !== r : false, pain: true };
    }
    if (l !== null && r !== null) {
      return { final: Math.min(l, r), asymmetric: l !== r, pain: false };
    }
    return { final: null, asymmetric: false, pain: false };
  }
  const f = item.final_score;
  if (clearingPositive || f === 0) {
    return { final: 0, asymmetric: false, pain: true };
  }
  return { final: f, asymmetric: false, pain: false };
}

export const FmsAssessmentPage: React.FC<Props> = ({ assessmentId, onNavigate }) => {
  const { isMobileUi } = usePhonePreview();
  const [assessment, setAssessment] = useState<AssessmentDetail | null>(null);
  const [itemsMap, setItemsMap] = useState<LocalItemMap>(() => createInitialMap());
  const [stepIdx, setStepIdx] = useState(0);
  const [slideDir, setSlideDir] = useState<'next' | 'prev'>('next');
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const [overallNotes, setOverallNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [showRubric, setShowRubric] = useState(true);
  const [showBodyPicker, setShowBodyPicker] = useState(false);
  const [selectedTransferCodes, setSelectedTransferCodes] = useState<FmsMovementCode[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        setLoadError('');
        const res = await api.getAssessment(assessmentId);
        if (cancelled) return;
        setAssessment(res.assessment);
        const initial = createInitialMap(res.assessment.fms_items);
        setItemsMap(initial);
        setOverallNotes(res.assessment.overall_notes || '');
        if (res.assessment.status === 'COMPLETED') {
          setStepIdx(7);
        }
      } catch (err: any) {
        if (!cancelled) setLoadError(err?.message || '加载评估失败');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [assessmentId]);

  const computedList = useMemo(() => {
    return FMS_MOVEMENTS.map((cfg) => {
      const raw = itemsMap[cfg.code];
      const calc = calculateFinal(raw, cfg.bilateral, cfg.hasClearing);
      return { cfg, raw, ...calc };
    });
  }, [itemsMap]);

  const abnormalEntries = useMemo(() => {
    return computedList.filter((entry) => entry.pain || entry.final === 1 || entry.asymmetric);
  }, [computedList]);

  const painEntries = useMemo(() => computedList.filter((e) => e.pain), [computedList]);

  useEffect(() => {
    const validCodes = new Set(abnormalEntries.map((e) => e.cfg.code));
    const painCodes = painEntries.map((e) => e.cfg.code);
    setSelectedTransferCodes((prev) => {
      const kept = prev.filter((c) => validCodes.has(c));
      if (stepIdx === 7 && kept.length === 0 && painCodes.length > 0) {
        return painCodes;
      }
      return kept;
    });
  }, [stepIdx, abnormalEntries, painEntries]);

  const totalScore = useMemo(() => computedList.reduce((acc, cur) => acc + (cur.final ?? 0), 0), [computedList]);
  const scoredCount = useMemo(() => computedList.filter((c) => c.final !== null).length, [computedList]);
  const pendingClearingEntries = useMemo(
    () => computedList.filter((e) => e.cfg.hasClearing && e.final !== null && e.raw.clearing_test_result === 'NA'),
    [computedList]
  );

  const radarItems = useMemo(() => {
    return computedList
      .filter((c) => c.final !== null)
      .map((c) => ({
        ...c.raw,
        final_score: c.final,
        is_asymmetric: c.asymmetric,
        nameZh: c.cfg.titleZh,
      }));
  }, [computedList]);

  const summaryHotspots = useMemo(() => {
    return buildMemberBodyHotspots({
      injuryHistory: assessment?.member?.injury_history || [],
      fmsItems: radarItems,
    });
  }, [assessment, radarItems]);

  const suggestedSfmaFromSelection = useMemo(() => {
    const set = new Set<SfmaPatternCode>();
    for (const code of selectedTransferCodes) {
      const cfg = FMS_MOVEMENT_MAP[code];
      cfg?.suggestedSfma.forEach((p) => set.add(p));
    }
    return Array.from(set);
  }, [selectedTransferCodes]);

  const updateItem = (code: FmsMovementCode, patch: Partial<FmsItemRecord>) => {
    if (patch.clearing_test_result) {
      setActionError('');
    }
    setItemsMap((prev) => {
      const nextItem = { ...prev[code], ...patch };
      const cfg = FMS_MOVEMENT_MAP[code];
      const nextCalc = calculateFinal(nextItem, cfg.bilateral, cfg.hasClearing);
      if (!nextCalc.pain) {
        nextItem.pain_location = '';
      }
      return { ...prev, [code]: nextItem };
    });
  };

  const persistProgress = async (markCompleted = false) => {
    setSaving(true);
    setActionError('');
    try {
      const payloadItems = FMS_MOVEMENTS.map((cfg) => {
        const raw = itemsMap[cfg.code];
        const calc = calculateFinal(raw, cfg.bilateral, cfg.hasClearing);
        return { ...raw, final_score: calc.final, pain_location: calc.pain ? raw.pain_location : '' };
      }).filter((item) => {
        const cfg = FMS_MOVEMENT_MAP[item.movement_code];
        const hasExtra = item.notes.trim().length > 0 || item.media_urls.length > 0;
        const hasClearing = cfg.hasClearing && item.clearing_test_result !== 'NA';
        if (cfg.bilateral) {
          return item.left_score !== null || item.right_score !== null || hasClearing || hasExtra;
        }
        return item.final_score !== null || hasClearing || hasExtra;
      });

      const res = await api.saveFmsItems(assessmentId, {
        items: payloadItems,
        overall_notes: overallNotes,
        mark_completed: markCompleted,
      });
      setAssessment(res.assessment);
      return res.assessment;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOnly = async () => {
    try {
      await persistProgress(false);
    } catch (err: any) {
      setActionError(err?.message || '暂存失败');
    }
  };

  const goToStep = (nextIdx: number) => {
    setSlideDir(nextIdx >= stepIdx ? 'next' : 'prev');
    setStepIdx(nextIdx);
    setShowBodyPicker(false);
    setActionError('');
  };

  const handleOpenSummary = async () => {
    try {
      await persistProgress(false);
      setSlideDir('next');
      setStepIdx(7);
      setShowBodyPicker(false);
    } catch (err: any) {
      setActionError(err?.message || '保存失败');
    }
  };

  const handleNextOrSummary = async () => {
    if (currentCfg?.hasClearing && currentCalc && currentCalc.final !== null && currentItem?.clearing_test_result === 'NA') {
      setActionError(`请先完成必做排除测试「${currentCfg.clearingTitle}」并点选阴性或阳性后再继续`);
      return;
    }
    setActionError('');
    try {
      await persistProgress(stepIdx === 6 && scoredCount === 7);
      setSlideDir('next');
      setStepIdx((prev) => Math.min(7, prev + 1));
      setShowBodyPicker(false);
    } catch (err: any) {
      setActionError(err?.message || '保存失败');
    }
  };

  const handleFinishWithoutSfma = async () => {
    if (scoredCount === 0) {
      setActionError('请至少完成 1 项 FMS 动作评分后再生成报告');
      return;
    }
    if (pendingClearingEntries.length > 0) {
      setActionError(
        `尚有必做排除测试未确认：${pendingClearingEntries.map((e) => e.cfg.clearingTitle).join('、')}，请点击下方对应动作补测阴性或阳性后再生成报告`
      );
      return;
    }
    try {
      await persistProgress(true);
      onNavigate(`#/reports/${assessmentId}`);
    } catch (err: any) {
      setActionError(err?.message || '生成报告失败');
    }
  };

  const handleTransferToSfma = async () => {
    if (scoredCount === 0) {
      setActionError('请至少完成 1 项 FMS 动作评分后再转入 SFMA');
      return;
    }
    if (pendingClearingEntries.length > 0) {
      setActionError(
        `尚有必做排除测试未确认：${pendingClearingEntries.map((e) => e.cfg.clearingTitle).join('、')}，请先确认阴性或阳性后再转入 SFMA`
      );
      return;
    }
    if (selectedTransferCodes.length === 0) {
      setActionError('请至少勾选 1 项需要转入 SFMA 拆解的异常动作');
      return;
    }
    setTransferring(true);
    setActionError('');
    try {
      await persistProgress(true);
      const res = await api.transferFmsToSfma(assessmentId, selectedTransferCodes);
      onNavigate(`#/sfma/${res.sfma_assessment.id}`);
    } catch (err: any) {
      setActionError(err?.message || '转入 SFMA 失败');
    } finally {
      setTransferring(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 text-center text-sm text-[#647877]">
        正在加载 FMS 评估数据...
      </div>
    );
  }

  if (loadError || !assessment) {
    return (
      <div className="mx-auto max-w-6xl space-y-3 px-4 py-10">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {loadError || '找不到该评估记录'}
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

  const currentCfg = stepIdx < 7 ? FMS_MOVEMENTS[stepIdx] : null;
  const currentItem = currentCfg ? itemsMap[currentCfg.code] : null;
  const currentCalc = currentCfg && currentItem ? calculateFinal(currentItem, currentCfg.bilateral, currentCfg.hasClearing) : null;
  const currentPickedZones: BodyZoneId[] = currentItem ? mapTextToBodyZones(currentItem.pain_location) : [];

  const scoreTone = (val: number) => {
    if (val === 3) return 'emerald' as const;
    if (val === 2) return 'teal' as const;
    if (val === 1) return 'amber' as const;
    return 'rose' as const;
  };

  const handleStepPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest('button,input,textarea,label,select,svg')) {
      swipeStartRef.current = null;
      return;
    }
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleStepPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 68) {
      if (dx < 0) {
        handleNextOrSummary();
      } else if (stepIdx > 0) {
        goToStep(stepIdx - 1);
      }
    }
  };

  return (
    <div className={`mx-auto max-w-6xl space-y-4 ${isMobileUi ? 'p-4' : 'space-y-5 p-4 sm:p-6'}`}>
      {/* Top Bar */}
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
              <span className="rounded bg-[#176C6B]/14 px-2 py-0.5 text-[11px] font-bold text-[#176C6B]">FMS 7项</span>
              <h1 className={`truncate font-bold text-[#0f2322] ${isMobileUi ? 'text-base' : 'text-lg'}`}>
                {assessment.member?.name} 功能动作评估
              </h1>
            </div>
            <div className="tabular-nums text-xs text-[#647877]">
              已评 {scoredCount}/7 项 · 当前总分 <strong className="text-[#0f2322]">{totalScore}/21</strong>
              {painEntries.length > 0 && (
                <span className="ml-2 font-semibold text-rose-600">
                  · {painEntries.length} 项疼痛异常
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveOnly}
            disabled={saving}
            className="pressable inline-flex items-center gap-1.5 rounded-xl border border-[#102626]/12 bg-[#fafdfc] px-3.5 py-2 text-xs font-semibold text-[#3a4b4a] hover:bg-[#f1f5f4]"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? '保存中...' : '暂存进度'}
          </button>
          <button
            type="button"
            onClick={handleOpenSummary}
            className="pressable inline-flex items-center gap-1.5 rounded-xl bg-[#0f2322] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1b3a38]"
          >
            完测汇总与分流
          </button>
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      )}

      {/* 7-Step Progress Bar + Summary Tab */}
      <div
        className={
          isMobileUi
            ? 'no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1'
            : 'grid grid-cols-4 gap-2 sm:grid-cols-8'
        }
      >
        {computedList.map(({ cfg, raw, final, asymmetric, pain }, idx) => {
          const active = stepIdx === idx;
          const pendingClearing = cfg.hasClearing && final !== null && raw.clearing_test_result === 'NA';
          return (
            <button
              key={cfg.code}
              type="button"
              onClick={() => goToStep(idx)}
              className={`pressable relative flex flex-col items-start rounded-xl border p-2.5 text-left transition ${
                isMobileUi ? 'min-w-[92px] shrink-0' : ''
              } ${
                active
                  ? 'border-[#176C6B] bg-[#176C6B]/10 ring-2 ring-[#176C6B]/20'
                  : 'border-[#102626]/10 bg-[#fafdfc] hover:border-[#176C6B]/40'
              }`}
            >
              <div className="flex w-full items-center justify-between text-[11px] font-semibold text-[#647877]">
                <span>0{cfg.order}</span>
                {pain ? (
                  <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">0分痛</span>
                ) : pendingClearing ? (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">待做排除</span>
                ) : final !== null ? (
                  <span
                    className={`tabular-nums rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      final === 3
                        ? 'bg-emerald-100 text-emerald-800'
                        : final === 2
                        ? 'bg-[#176C6B]/14 text-[#176C6B]'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {final}分
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-300">待评</span>
                )}
              </div>
              <div className="mt-1 line-clamp-1 text-xs font-bold text-[#0f2322]">{cfg.titleZh.split('（')[0]}</div>
              {pendingClearing ? (
                <span className="mt-0.5 text-[10px] font-medium text-amber-700">排除待确认</span>
              ) : (
                asymmetric && <span className="mt-0.5 text-[10px] font-medium text-amber-700">左右不等</span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={handleOpenSummary}
          className={`pressable flex flex-col items-start justify-center rounded-xl border p-2.5 text-left transition ${
            isMobileUi ? 'min-w-[88px] shrink-0' : ''
          } ${
            stepIdx === 7
              ? 'border-[#176C6B] bg-[#176C6B] text-white'
              : 'border-[#102626]/10 bg-[#f1f5f4] text-[#3a4b4a] hover:bg-slate-200'
          }`}
        >
          <span className="text-[11px] opacity-80">第 8 步</span>
          <span className="mt-0.5 text-xs font-bold">汇总与转入</span>
        </button>
      </div>

      {/* Step 0..6: Single Movement Scoring Workspace */}
      {stepIdx < 7 && currentCfg && currentItem && currentCalc && (
        <div
          key={currentCfg.code}
          onPointerDown={handleStepPointerDown}
          onPointerUp={handleStepPointerUp}
          className={`grid gap-5 ${isMobileUi ? 'grid-cols-1' : 'gap-6 lg:grid-cols-12'} ${
            slideDir === 'next' ? 'step-enter-next' : 'step-enter-prev'
          }`}
        >
          <div className={`space-y-4 ${isMobileUi ? '' : 'lg:col-span-5'}`}>
            <div className="studio-card p-5">
              <div>
                <span className="text-xs font-bold text-[#176C6B]">第 {currentCfg.order} / 7 项</span>
                <h2 className="mt-0.5 text-xl font-bold text-[#0f2322]">{currentCfg.titleZh}</h2>
                <p className="mt-1 text-xs text-[#647877]">{currentCfg.subtitleZh}</p>
              </div>

              <div className="mt-4">
                <MovementIllustration code={currentCfg.code} />
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0f2322]">动作引导与评分标准</span>
                  <button
                    type="button"
                    onClick={() => setShowRubric(!showRubric)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#176C6B]"
                  >
                    <Info className="h-3.5 w-3.5" />
                    {showRubric ? '收起' : '展开'}
                  </button>
                </div>

                {showRubric && (
                  <div className="space-y-3 pt-1">
                    <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#3a4b4a]">
                      {currentCfg.cues.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>

                    <div className="studio-inset space-y-1.5 p-3 text-xs">
                      {([3, 2, 1, 0] as const).map((score) => (
                        <div key={score} className="flex gap-2">
                          <span
                            className={`mt-0.5 inline-flex h-4 w-6 shrink-0 items-center justify-center rounded font-bold ${
                              score === 3
                                ? 'bg-emerald-100 text-emerald-800'
                                : score === 2
                                ? 'bg-[#176C6B]/14 text-[#176C6B]'
                                : score === 1
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {score}分
                          </span>
                          <span className="leading-relaxed text-[#3a4b4a]">{currentCfg.rubric[score]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Touch-Friendly Scoring Controls */}
          <div className={`studio-card space-y-5 ${isMobileUi ? 'p-4' : 'p-6 lg:col-span-7'}`}>
            <div className="studio-inset flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <div className="text-xs text-[#647877]">本项最终得分（自动按短板侧与排除测试计算）</div>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className="tabular-nums text-2xl font-extrabold text-[#0f2322]">
                    {currentCalc.final !== null ? `${currentCalc.final} 分` : '尚未打分'}
                  </span>
                  {currentCalc.asymmetric && (
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                      左右不对称（左 {currentItem.left_score} / 右 {currentItem.right_score}）
                    </span>
                  )}
                </div>
              </div>

              {currentCalc.pain && (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700">
                  <AlertTriangle className="h-4 w-4" />
                  已标记疼痛异常 · 完测后可按需转入 SFMA
                </div>
              )}
            </div>

            {currentCfg.bilateral ? (
              <div className={`grid gap-4 ${isMobileUi ? 'grid-cols-1' : 'sm:grid-cols-2'}`}>
                <div>
                  <div className="mb-2 text-sm font-bold text-[#0f2322]">左侧得分</div>
                  <SlidingSegmentedControl
                    fullWidth
                    value={currentItem.left_score !== null ? String(currentItem.left_score) : ''}
                    onChange={(val) => updateItem(currentCfg.code, { left_score: Number(val) })}
                    options={[3, 2, 1, 0].map((v) => ({
                      value: String(v),
                      label: `${v}分`,
                      tone: scoreTone(v),
                    }))}
                  />
                </div>

                <div>
                  <div className="mb-2 text-sm font-bold text-[#0f2322]">右侧得分</div>
                  <SlidingSegmentedControl
                    fullWidth
                    value={currentItem.right_score !== null ? String(currentItem.right_score) : ''}
                    onChange={(val) => updateItem(currentCfg.code, { right_score: Number(val) })}
                    options={[3, 2, 1, 0].map((v) => ({
                      value: String(v),
                      label: `${v}分`,
                      tone: scoreTone(v),
                    }))}
                  />
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-2 text-sm font-bold text-[#0f2322]">动作评分（整体）</div>
                <SlidingSegmentedControl
                  fullWidth
                  value={currentItem.final_score !== null ? String(currentItem.final_score) : ''}
                  onChange={(val) => updateItem(currentCfg.code, { final_score: Number(val) })}
                  options={[3, 2, 1, 0].map((v) => ({
                    value: String(v),
                    label: `${v} 分`,
                    tone: scoreTone(v),
                  }))}
                />
              </div>
            )}

            {currentCfg.hasClearing && (
              <div
                className={`rounded-2xl border p-4 transition ${
                  currentItem.clearing_test_result === 'POSITIVE'
                    ? 'border-rose-300 bg-rose-50/60'
                    : currentItem.clearing_test_result === 'NA'
                    ? 'border-amber-300/80 bg-amber-50/45'
                    : 'border-emerald-200 bg-[#f4faf7]'
                }`}
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold tracking-wide text-[#176C6B]">步骤二 · 必做排除测试</div>
                    <div className="text-sm font-bold text-[#0f2322]">{currentCfg.clearingTitle}</div>
                  </div>
                  <span
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      currentItem.clearing_test_result === 'POSITIVE'
                        ? 'bg-rose-100 text-rose-800'
                        : currentItem.clearing_test_result === 'NEGATIVE'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {currentItem.clearing_test_result === 'POSITIVE'
                      ? '阳性 · 有痛（记 0 分）'
                      : currentItem.clearing_test_result === 'NEGATIVE'
                      ? '阴性 · 无痛'
                      : '待确认（必测）'}
                  </span>
                </div>

                <div className={`grid items-start gap-4 ${isMobileUi ? 'grid-cols-1' : 'md:grid-cols-12'}`}>
                  {currentCfg.clearingCode && (
                    <div className={isMobileUi ? '' : 'md:col-span-6'}>
                      <MovementIllustration code={currentCfg.clearingCode} compact />
                    </div>
                  )}

                  <div className={`space-y-3 ${currentCfg.clearingCode && !isMobileUi ? 'md:col-span-6' : isMobileUi ? '' : 'md:col-span-12'}`}>
                    {currentCfg.clearingSteps && currentCfg.clearingSteps.length > 0 ? (
                      <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-[#3a4b4a]">
                        {currentCfg.clearingSteps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    ) : (
                      <p className="text-xs leading-relaxed text-[#647877]">{currentCfg.clearingCues}</p>
                    )}

                    {currentCfg.clearingBilateral && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800">
                        左右双侧均需测试，任一侧诱发疼痛即判定阳性
                      </div>
                    )}

                    <div className="pt-1">
                      <SlidingSegmentedControl
                        fullWidth
                        size="sm"
                        value={currentItem.clearing_test_result === 'NA' ? '' : currentItem.clearing_test_result}
                        onChange={(val) =>
                          updateItem(currentCfg.code, {
                            clearing_test_result: val as 'NEGATIVE' | 'POSITIVE',
                          })
                        }
                        options={[
                          { value: 'NEGATIVE', label: '阴性（无痛）', tone: 'emerald' },
                          { value: 'POSITIVE', label: '阳性（有痛 → 0分）', tone: 'rose' },
                        ]}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {currentCalc.pain && (
              <div className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/75 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800">
                    <AlertTriangle className="h-4 w-4" />
                    请标注具体疼痛部位（将带入完测汇总与人体热力图）
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBodyPicker(!showBodyPicker)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <MapPin className="h-3 w-3" />
                    {showBodyPicker ? '收起人体点选' : '人体图点选痛点'}
                  </button>
                </div>

                {showBodyPicker && (
                  <div className="rounded-xl bg-white p-3">
                    <InteractiveBodyMap
                      mode="picker"
                      selectedZones={currentPickedZones}
                      onToggleZone={(_id, labelZh) =>
                        updateItem(currentCfg.code, {
                          pain_location: togglePainLocationTag(currentItem.pain_location, labelZh),
                        })
                      }
                      compact
                    />
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {currentCfg.painTagSuggestions.map((tag) => {
                    const active = currentItem.pain_location.split('、').includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          updateItem(currentCfg.code, {
                            pain_location: togglePainLocationTag(currentItem.pain_location, tag),
                          })
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? 'border-rose-600 bg-rose-600 text-white'
                            : 'border-rose-200 bg-white text-rose-700 hover:bg-rose-100'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={currentItem.pain_location}
                  onChange={(e) => updateItem(currentCfg.code, { pain_location: e.target.value })}
                  placeholder="可继续补充或手写疼痛位置描述（如：右肩前侧抬举夹挤痛）"
                  className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm text-[#0f2322] outline-none focus:border-rose-500"
                />
              </div>
            )}

            <MediaUploadField
              urls={currentItem.media_urls}
              onChange={(media_urls) => updateItem(currentCfg.code, { media_urls })}
              movementCode={currentCfg.code}
              movementTitle={currentCfg.titleZh}
              sampleImageUrl={getMovementSampleImage(currentCfg.code)}
              onAppendNote={(summary) =>
                updateItem(currentCfg.code, { notes: appendPoseNote(currentItem.notes, summary) })
              }
            />

            <div>
              <label className="mb-1 block text-xs font-medium text-[#647877]">动作观察与代偿细节备注</label>
              <textarea
                rows={2}
                value={currentItem.notes}
                onChange={(e) => updateItem(currentCfg.code, { notes: e.target.value })}
                placeholder="记录脚跟是否离地、膝内扣、骨盆倾斜或代偿特征..."
                className="w-full rounded-xl border border-slate-200 bg-[#f1f5f4] px-3 py-2 text-sm outline-none focus:border-[#176C6B] focus:bg-white"
              />
            </div>

            {actionError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {actionError}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={stepIdx === 0}
                onClick={() => goToStep(Math.max(0, stepIdx - 1))}
                className="pressable inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-[#3a4b4a] hover:bg-[#f1f5f4] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                上一项
              </button>

              <button
                type="button"
                onClick={handleNextOrSummary}
                disabled={saving}
                className="pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#176C6B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#125655] disabled:opacity-60"
              >
                {stepIdx === 6 ? '保存并查看完测汇总' : '保存并下一项'}
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step 7: Post-FMS Completion Summary & Selective Transfer to SFMA */}
      {stepIdx === 7 && (
        <div className="space-y-6">
          <div className={`studio-card grid gap-4 p-5 sm:p-6 ${isMobileUi ? 'grid-cols-2' : 'md:grid-cols-4'}`}>
            <div>
              <div className="text-xs font-medium text-[#647877]">FMS 综合总分</div>
              <div className="tabular-nums mt-1 text-3xl font-extrabold text-[#176C6B]">
                {totalScore} <span className="text-base font-medium text-[#647877]">/ 21 分</span>
              </div>
              <div className="mt-1 text-xs text-[#647877]">
                {totalScore >= 14 ? '达到 14 分基础门槛' : '低于 14 分损伤风险参考线'}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-[#647877]">完成度</div>
              <div className="tabular-nums mt-1 text-2xl font-bold text-[#0f2322]">{scoredCount} / 7 项</div>
              {scoredCount < 7 && (
                <div className="mt-1 text-xs text-amber-700">尚有未评分项目，可点击上方步骤补充</div>
              )}
            </div>
            <div>
              <div className="text-xs font-medium text-[#647877]">左右不对称项</div>
              <div className="tabular-nums mt-1 text-2xl font-bold text-[#C4633F]">
                {computedList.filter((c) => c.asymmetric).length} 项
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-[#647877]">疼痛 / 0分预警</div>
              <div className="tabular-nums mt-1 text-2xl font-bold text-rose-600">{painEntries.length} 项</div>
            </div>
          </div>

          {/* Visual Radar + Body Heatmap Row */}
          <div className={`grid gap-5 ${isMobileUi ? 'grid-cols-1' : 'gap-6 lg:grid-cols-12'}`}>
            <div className={`studio-card p-5 ${isMobileUi ? '' : 'lg:col-span-7'}`}>
              <h3 className="mb-3 text-sm font-bold text-[#0f2322]">本次 FMS 7 维雷达轮廓</h3>
              <FmsRadarChart theme="light" items={radarItems} onSelectAxis={(code) => {
                const idx = FMS_MOVEMENTS.findIndex((m) => m.code === code);
                if (idx >= 0) goToStep(idx);
              }} />
            </div>
            <div className={`studio-card p-5 ${isMobileUi ? '' : 'lg:col-span-5'}`}>
              <h3 className="mb-3 text-sm font-bold text-[#0f2322]">身体疼痛热区总览</h3>
              <InteractiveBodyMap mode="heatmap" hotspots={summaryHotspots} compact />
            </div>
          </div>

          <div className={`grid gap-5 ${isMobileUi ? 'grid-cols-1' : 'gap-6 lg:grid-cols-12'}`}>
            <div className={`studio-card p-5 ${isMobileUi ? '' : 'lg:col-span-6'}`}>
              <h3 className="text-base font-bold text-[#0f2322]">7 大动作完测明细</h3>
              <div className="mt-3 divide-y divide-slate-100">
                {computedList.map(({ cfg, raw, final, asymmetric, pain }, idx) => (
                  <div key={cfg.code} className="flex items-center justify-between py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setStepIdx(idx)}
                          className="text-sm font-semibold text-[#0f2322] hover:text-[#176C6B]"
                        >
                          {cfg.order}. {cfg.titleZh}
                        </button>
                        {asymmetric && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            左{raw.left_score}/右{raw.right_score}
                          </span>
                        )}
                        {raw.clearing_test_result === 'POSITIVE' && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                            排除测试阳性
                          </span>
                        )}
                        {cfg.hasClearing && final !== null && raw.clearing_test_result === 'NA' && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            排除待确认
                          </span>
                        )}
                      </div>
                      {raw.pain_location && (
                        <div className="mt-0.5 text-xs text-rose-600">痛点：{raw.pain_location}</div>
                      )}
                    </div>
                    <span
                      className={`tabular-nums rounded-lg px-2.5 py-1 text-xs font-bold ${
                        pain
                          ? 'bg-rose-100 text-rose-700'
                          : final === 3
                          ? 'bg-emerald-100 text-emerald-800'
                          : final === 2
                          ? 'bg-[#176C6B]/14 text-[#176C6B]'
                          : final === 1
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {final !== null ? `${final} 分` : '未评'}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <label className="mb-1 block text-xs font-semibold text-[#3a4b4a]">FMS 总体评估总结备注</label>
                <textarea
                  rows={2}
                  value={overallNotes}
                  onChange={(e) => setOverallNotes(e.target.value)}
                  placeholder="补充整体动作印象或训练建议..."
                  className="w-full rounded-xl border border-slate-200 bg-[#f1f5f4] px-3 py-2 text-sm outline-none focus:border-[#176C6B] focus:bg-white"
                />
              </div>
            </div>

            <div className={`studio-card flex flex-col justify-between border-[#176C6B]/25 bg-gradient-to-br from-white to-[#f1f5f4] p-5 sm:p-6 ${isMobileUi ? '' : 'lg:col-span-6'}`}>
              <div>
                <div className="flex items-center gap-2 text-base font-bold text-[#0f2322]">
                  <Layers className="h-5 w-5 text-[#176C6B]" />
                  异常项汇总与按需转入 SFMA
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#647877]">
                  {scoredCount === 7 && pendingClearingEntries.length === 0
                    ? '全部 FMS 动作与排除测试已完测。您可以勾选异常项按需转入 SFMA 做精准拆解，或直接生成 FMS 报告。'
                    : `当前已评 ${scoredCount}/7 项${pendingClearingEntries.length > 0 ? `，另有 ${pendingClearingEntries.length} 项必做排除测试待确认` : ''}。请点击左侧未完项目补充后，再转入 SFMA 或生成报告。`}
                </p>

                {abnormalEntries.length === 0 ? (
                  <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                    <div className="flex items-center gap-2 font-bold">
                      <CheckCircle2 className="h-4 w-4" />
                      未检测到疼痛、1 分障碍或不对称项！
                    </div>
                    <p className="mt-1 text-xs">
                      会员动作质量表现优秀，无需转入 SFMA，可直接生成本次 FMS 完整评估报告。
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#3a4b4a]">可转入异常项（默认已勾选所有 0 分/疼痛项）</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedTransferCodes(
                            selectedTransferCodes.length === abnormalEntries.length
                              ? []
                              : abnormalEntries.map((e) => e.cfg.code)
                          )
                        }
                        className="font-semibold text-[#176C6B] hover:underline"
                      >
                        {selectedTransferCodes.length === abnormalEntries.length ? '取消全选' : '全选所有异常项'}
                      </button>
                    </div>

                    {abnormalEntries.map(({ cfg, raw, pain, final, asymmetric }) => {
                      const checked = selectedTransferCodes.includes(cfg.code);
                      return (
                        <label
                          key={cfg.code}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                            checked ? 'border-[#176C6B] bg-white shadow-2xs' : 'border-slate-200 bg-white/70'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedTransferCodes((prev) =>
                                prev.includes(cfg.code) ? prev.filter((c) => c !== cfg.code) : [...prev, cfg.code]
                              )
                            }
                            className="mt-1 h-4 w-4 rounded accent-[#176C6B]"
                          />
                          <div className="flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#0f2322]">{cfg.titleZh}</span>
                              {pain && (
                                <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                  疼痛/阳性 (0分)
                                </span>
                              )}
                              {!pain && final === 1 && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                  1分受限
                                </span>
                              )}
                              {!pain && asymmetric && (
                                <span className="rounded bg-[#176C6B]/14 px-1.5 py-0.5 text-[10px] font-semibold text-[#176C6B]">
                                  左右不对称
                                </span>
                              )}
                            </div>
                            <div className="mt-1 text-xs text-[#647877]">
                              {raw.pain_location ? `疼痛位置：${raw.pain_location} · ` : ''}
                              建议关联 SFMA 顶层：
                              {cfg.suggestedSfma.map((p) => SFMA_PATTERN_MAP[p]?.titleZh).join('、')}
                            </div>
                          </div>
                        </label>
                      );
                    })}

                    {suggestedSfmaFromSelection.length > 0 && (
                      <div className="rounded-xl border border-[#176C6B]/20 bg-[#176C6B]/8 p-3 text-xs text-[#0f2322]">
                        <div className="flex items-center gap-1.5 font-bold text-[#176C6B]">
                          <Sparkles className="h-3.5 w-3.5" />
                          转入后将在 SFMA 中自动高亮以下推荐顶层模式：
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {suggestedSfmaFromSelection.map((p) => (
                            <span key={p} className="rounded-md bg-white px-2 py-0.5 font-semibold text-[#176C6B] shadow-2xs">
                              {SFMA_PATTERN_MAP[p]?.titleZh}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className={`mt-6 flex flex-col gap-2.5 border-t border-slate-200/70 pt-4 ${isMobileUi ? '' : 'sm:flex-row'}`}>
                {abnormalEntries.length > 0 && (
                  <button
                    type="button"
                    disabled={transferring || selectedTransferCodes.length === 0}
                    onClick={handleTransferToSfma}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#176C6B] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#125655] disabled:opacity-50"
                  >
                    {transferring ? '正在创建关联 SFMA...' : '按所选转入 SFMA 专项评估'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleFinishWithoutSfma}
                  className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                    abnormalEntries.length === 0
                      ? 'flex-1 bg-[#176C6B] text-white hover:bg-[#125655]'
                      : 'border border-slate-300 bg-white text-[#3a4b4a] hover:bg-slate-50'
                  }`}
                >
                  <FileText className="h-4 w-4" />
                  {abnormalEntries.length > 0 ? '暂不转入，直接生成 FMS 报告' : '完成评估并生成 FMS 报告'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
