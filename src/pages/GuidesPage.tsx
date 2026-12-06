import React, { useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { FMS_CLEARING_TESTS, FMS_MOVEMENTS } from '../data/fmsConfig';
import { SFMA_TOP_TIER_PATTERNS } from '../data/sfmaConfig';
import { MovementIllustration } from '../components/MovementIllustration';
import { SlidingSegmentedControl } from '../components/SlidingSegmentedControl';
import { usePhonePreview } from '../components/PhonePreviewShell';

export const GuidesPage: React.FC = () => {
  const { isMobileUi } = usePhonePreview();
  const [moduleFilter, setModuleFilter] = useState<'ALL' | 'FMS' | 'CLEARING' | 'SFMA'>('ALL');
  const [query, setQuery] = useState('');

  const items = [
    ...FMS_MOVEMENTS.map((m) => ({
      code: m.code,
      module: 'FMS' as const,
      title: m.titleZh,
      subtitle: m.subtitleZh,
      cues: m.cues,
      extra: m.clearingTitle ? `必做排除测试：${m.clearingTitle}` : null,
      rubricLines: [
        `3分：${m.rubric[3]}`,
        `2分：${m.rubric[2]}`,
        `1分：${m.rubric[1]}`,
        `0分：${m.rubric[0]}`,
      ],
    })),
    ...FMS_CLEARING_TESTS.map((c) => ({
      code: c.code,
      module: 'CLEARING' as const,
      title: c.titleZh,
      subtitle: c.subtitleZh,
      cues: c.steps,
      extra: `防漏测规则：完成「${c.parentTitle}」评分后必须立即加做此测试，阳性即判主动作 0 分。`,
      rubricLines: c.rubricLines,
    })),
    ...SFMA_TOP_TIER_PATTERNS.map((p) => ({
      code: p.code,
      module: 'SFMA' as const,
      title: p.titleZh,
      subtitle: p.subtitleZh,
      cues: p.cues,
      extra: `拆解线索：${p.dnHint}`,
      rubricLines: [`FN 达标标准：${p.fnCriteria}`],
    })),
  ].filter((item) => {
    if (moduleFilter !== 'ALL' && item.module !== moduleFilter) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.subtitle.toLowerCase().includes(q) ||
      item.cues.some((c) => c.toLowerCase().includes(q))
    );
  });

  const totalCount = FMS_MOVEMENTS.length + FMS_CLEARING_TESTS.length + SFMA_TOP_TIER_PATTERNS.length;

  return (
    <div className={`mx-auto max-w-6xl space-y-5 ${isMobileUi ? 'px-4 py-4' : 'px-4 py-6 sm:px-7'}`}>
      <div className={`flex flex-col justify-between gap-3.5 ${isMobileUi ? '' : 'sm:flex-row sm:items-center'}`}>
        <div>
          <h1 className={`flex items-center gap-2 font-extrabold tracking-tight text-[#0f2322] ${isMobileUi ? 'text-xl' : 'text-2xl'}`}>
            <BookOpen className="h-5 w-5 text-[#176C6B] sm:h-6 sm:w-6" />
            动作图鉴与标准库
          </h1>
          <p className="mt-1 text-xs text-[#647877] sm:text-sm">
            FMS 7 项支持起止姿态「滑帘对照」，3 项排除与 SFMA 10 项配备 16:9 双联高清图解。
          </p>
        </div>

        <div className={`flex flex-col gap-2.5 ${isMobileUi ? '' : 'sm:flex-row sm:items-center'}`}>
          <div className="no-scrollbar overflow-x-auto pb-0.5">
            <SlidingSegmentedControl
              size="sm"
              value={moduleFilter}
              onChange={(val) => setModuleFilter(val as 'ALL' | 'FMS' | 'CLEARING' | 'SFMA')}
              options={[
                { value: 'ALL', label: '全部', badge: totalCount },
                { value: 'FMS', label: 'FMS 7项' },
                { value: 'CLEARING', label: '排除 3项', tone: 'amber' },
                { value: 'SFMA', label: 'SFMA 10项', tone: 'clay' },
              ]}
            />
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#647877]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索动作名称或要点..."
              className={`w-full rounded-xl border border-[#102626]/10 bg-[#fafdfc] py-2 pl-9 pr-3 text-sm outline-none focus:border-[#176C6B] ${isMobileUi ? '' : 'sm:w-56'}`}
            />
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="studio-card border-dashed p-12 text-center text-sm text-[#647877]">
          未找到与“{query}”相关的动作图解，请尝试清空搜索词或切换分类查看。
        </div>
      ) : (
        <div className={`grid gap-4 ${isMobileUi ? 'grid-cols-1' : 'md:grid-cols-2 gap-5'}`}>
          {items.map((item) => (
            <div key={item.code} className="studio-card flex flex-col p-4 sm:p-5">
              <div className="mb-3">
                <span
                  className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${
                    item.module === 'FMS'
                      ? 'bg-[#176C6B]/12 text-[#176C6B]'
                      : item.module === 'CLEARING'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-[#C4633F]/14 text-[#a84b2c]'
                  }`}
                >
                  {item.module === 'CLEARING' ? 'FMS 排除测试' : item.module}
                </span>
                <h2 className="mt-1.5 text-base font-bold text-[#0f2322] sm:text-lg">{item.title}</h2>
                <p className="mt-0.5 text-xs text-[#647877]">{item.subtitle}</p>
              </div>

              <MovementIllustration code={item.code} compact />

              <div className="mt-4 space-y-2 text-xs text-[#3a4b4a]">
                <div className="font-bold text-[#0f2322]">动作引导口令：</div>
                <ul className="list-disc space-y-1 pl-4">
                  {item.cues.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>

                <div className="pt-1 font-bold text-[#0f2322]">评分与判定准则：</div>
                <div className="studio-inset space-y-1 p-2.5 text-[11px] leading-relaxed text-[#3a4b4a]">
                  {item.rubricLines.map((line) => (
                    <div key={line}>{line}</div>
                  ))}
                </div>

                {item.extra && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
                    {item.extra}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
