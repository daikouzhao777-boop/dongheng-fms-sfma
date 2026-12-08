import React from 'react';
import { Activity, ArrowRight, Cpu, Layers, ScanLine, ShieldAlert } from 'lucide-react';
import { PoseAnalyzerWorkbench } from '../components/PoseAnalyzerWorkbench';
import { PreviewSwitchPill, usePhonePreview } from '../components/PhonePreviewShell';

export interface PoseLabPageProps {
  isGuest?: boolean;
  onNavigate: (hash: string) => void;
}

export const PoseLabPage: React.FC<PoseLabPageProps> = ({ isGuest = false, onNavigate }) => {
  const { isMobileUi } = usePhonePreview();

  return (
    <div className={`min-w-0 ${isGuest ? 'min-h-full bg-[#050c0c] text-slate-100' : ''}`}>
      {isGuest && (
        <header className="sticky top-0 z-20 border-b border-[#2fd3c5]/14 bg-[#071212]/90 backdrop-blur-md">
          <div
            className={`mx-auto flex max-w-7xl items-center justify-between gap-2.5 ${
              isMobileUi ? 'px-4 py-2.5' : 'px-6 py-3 sm:px-8'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className={`flex shrink-0 items-center justify-center rounded-xl bg-[#2FD3C5] text-[#051212] shadow-xs ${
                  isMobileUi ? 'h-8 w-8' : 'h-9 w-9'
                }`}
              >
                <Activity className={isMobileUi ? 'h-4 w-4' : 'h-5 w-5'} />
              </div>
              <div className="min-w-0">
                <div
                  className={`truncate font-extrabold tracking-tight text-white ${
                    isMobileUi ? 'text-sm' : 'text-base'
                  }`}
                >
                  动衡光学实验室
                </div>
                {!isMobileUi && (
                  <div className="truncate text-[11px] font-medium text-[#7ea19f]">
                    Web Worker 零阻塞推理 · One-Euro 实时防抖 · 端侧隐私零上传
                  </div>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {!isMobileUi && <PreviewSwitchPill compact />}
              <button
                type="button"
                onClick={() => onNavigate('#/login')}
                className="pressable inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#2FD3C5] px-3.5 py-2 text-xs font-extrabold text-[#061313] shadow-[0_8px_22px_-6px_rgba(47,211,197,0.55)] transition hover:bg-[#5ce2d6]"
              >
                进入教练工作台
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>
      )}

      <div className={`mx-auto max-w-7xl space-y-4 ${isMobileUi ? 'p-3.5 pb-6' : 'p-5 sm:p-6'}`}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="space-y-1">
            <h1
              className={`flex items-center gap-2 font-extrabold tracking-tight ${
                isGuest ? 'text-white' : 'text-[#0f2322]'
              } ${isMobileUi ? 'text-lg' : 'text-xl'}`}
            >
              <ScanLine className={isGuest ? 'h-5 w-5 text-[#2FD3C5]' : 'h-5 w-5 text-[#176C6B]'} />
              AI 姿态光学分析实验室
            </h1>
            <p className={`text-xs leading-relaxed ${isGuest ? 'text-slate-400' : 'text-[#647877]'}`}>
              支持照片/短视频精准抽帧与实时摄像头 60fps 追踪；所有图像与视频均在本地浏览器完成骨骼解算。
            </p>
          </div>
        </div>

        <PoseAnalyzerWorkbench mode="lab" />

        <section
          aria-label="端侧技术架构与临床声明"
          className={`rounded-2xl border p-4 space-y-3 ${
            isGuest
              ? 'border-white/10 bg-[#081313] text-slate-200'
              : 'border-[#102626]/10 bg-[#fafdfc] text-[#0f2322] shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className={`flex items-center gap-2 text-xs font-bold ${isGuest ? 'text-[#2FD3C5]' : 'text-[#176C6B]'}`}>
              <Cpu className="h-4 w-4 shrink-0" />
              <span>端侧推理架构与临床边界</span>
            </div>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                isGuest
                  ? 'border-[#2fd3c5]/25 bg-[#2fd3c5]/10 text-[#2FD3C5]'
                  : 'border-[#176C6B]/20 bg-[#176C6B]/8 text-[#176C6B]'
              }`}
            >
              严格 Cache-First · 零影像上传
            </span>
          </div>

          <div className={`grid ${isMobileUi ? 'grid-cols-1 gap-2.5' : 'grid-cols-3 gap-3'}`}>
            <div
              className={`rounded-xl border p-3 text-xs leading-relaxed ${
                isGuest ? 'border-white/10 bg-[#0c1a1a]' : 'border-[#102626]/8 bg-[#f1f5f4]/80'
              }`}
            >
              <div className="mb-1 flex items-center gap-1.5 font-bold">
                <Cpu className={`h-3.5 w-3.5 ${isGuest ? 'text-[#2FD3C5]' : 'text-[#176C6B]'}`} />
                Web Worker + LRU 缓存
              </div>
              <p className={isGuest ? 'text-slate-400' : 'text-[#647877]'}>
                WASM 与 WebGL 推理下沉至独立 Worker 线程（不支持环境自动无缝回退），重复示例切换直接命中 LRU 0ms 缓存。
              </p>
            </div>

            <div
              className={`rounded-xl border p-3 text-xs leading-relaxed ${
                isGuest ? 'border-white/10 bg-[#0c1a1a]' : 'border-[#102626]/8 bg-[#f1f5f4]/80'
              }`}
            >
              <div className="mb-1 flex items-center gap-1.5 font-bold">
                <Layers className={`h-3.5 w-3.5 ${isGuest ? 'text-[#2FD3C5]' : 'text-[#176C6B]'}`} />
                零 Base64 滑帘 + One-Euro 防抖
              </div>
              <p className={isGuest ? 'text-slate-400' : 'text-[#647877]'}>
                硬件加速 Canvas 滑帘图层切换低于 0.5ms；实时摄像头模式启用自适应 One-Euro 滤波，静止稳定、深蹲不滞后。
              </p>
            </div>

            <div
              className={`rounded-xl border p-3 text-xs leading-relaxed ${
                isGuest ? 'border-white/10 bg-[#0c1a1a]' : 'border-[#102626]/8 bg-[#f1f5f4]/80'
              }`}
            >
              <div className="mb-1 flex items-center gap-1.5 font-bold">
                <ShieldAlert className="h-3.5 w-3.5 text-[#C4633F]" />
                辅助参考临床声明
              </div>
              <p className={isGuest ? 'text-slate-400' : 'text-[#647877]'}>
                AI 辅助测量参考，不替代临床评分与疼痛判断；实际 FMS/SFMA 评分与红灯痛点仍以持证教练现场评估为准。
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
