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
    <div className="min-w-0">
      {isGuest && (
        <header className="sticky top-0 z-20 border-b border-[#102626]/8 bg-[#fafdfc]/90 backdrop-blur-md">
          <div
            className={`mx-auto flex max-w-6xl items-center justify-between gap-2.5 ${
              isMobileUi ? 'px-4 py-3' : 'px-6 py-3.5 sm:px-8'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className={`flex shrink-0 items-center justify-center rounded-xl bg-[#176C6B] text-white shadow-xs ${
                  isMobileUi ? 'h-8 w-8' : 'h-9 w-9'
                }`}
              >
                <Activity className={isMobileUi ? 'h-4 w-4' : 'h-5 w-5'} />
              </div>
              <div className="min-w-0">
                <div
                  className={`truncate font-extrabold tracking-tight text-[#0f2322] ${
                    isMobileUi ? 'text-sm' : 'text-base'
                  }`}
                >
                  AI 姿态分析 · 免登录演示
                </div>
                {!isMobileUi && (
                  <div className="truncate text-[11px] font-medium text-[#647877]">
                    动衡评估平台 · 端侧视觉测量实验室
                  </div>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {!isMobileUi && <PreviewSwitchPill compact />}
              <button
                type="button"
                onClick={() => onNavigate('#/login')}
                className="pressable inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#176C6B] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_8px_20px_-8px_rgba(23,108,107,0.55)] transition hover:bg-[#125655]"
              >
                进入教练工作台
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>
      )}

      <div className={`mx-auto max-w-6xl space-y-5 ${isMobileUi ? 'p-4 pb-6' : 'p-6 sm:p-8'}`}>
        <div className="space-y-1.5">
          <h1
            className={`flex items-center gap-2 font-extrabold tracking-tight text-[#0f2322] ${
              isMobileUi ? 'text-xl' : 'text-2xl'
            }`}
          >
            <ScanLine className={isMobileUi ? 'h-5 w-5 text-[#176C6B]' : 'h-6 w-6 text-[#176C6B]'} />
            AI 姿态分析实验室
          </h1>
          <p className={`leading-relaxed text-[#647877] ${isMobileUi ? 'text-xs' : 'text-sm'}`}>
            基于端侧 MediaPipe Pose Landmarker 检测 33 个全身关键点，在本地浏览器完成骨骼连线与关节角度测量，原始影像无需上传至外部服务器。
          </p>
        </div>

        <PoseAnalyzerWorkbench mode="lab" />

        <section
          aria-label="端侧技术架构与临床声明"
          className={`rounded-2xl border border-[#102626]/10 bg-[#fafdfc] shadow-xs ${
            isMobileUi ? 'p-4 space-y-3' : 'p-5 space-y-3.5'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#176C6B]">
              <Cpu className="h-4 w-4 shrink-0" />
              <span>端侧推理说明与临床使用边界</span>
            </div>
            <span className="rounded-full border border-[#176C6B]/20 bg-[#176C6B]/8 px-2.5 py-0.5 text-[11px] font-semibold text-[#176C6B]">
              本地离线隐私保护
            </span>
          </div>

          <div className={`grid ${isMobileUi ? 'grid-cols-1 gap-2.5' : 'grid-cols-3 gap-3.5'}`}>
            <div className="rounded-xl border border-[#102626]/8 bg-[#f1f5f4]/80 p-3 text-xs leading-relaxed text-[#3a4b4a]">
              <div className="mb-1 flex items-center gap-1.5 font-bold text-[#0f2322]">
                <Cpu className="h-3.5 w-3.5 text-[#176C6B]" />
                端侧 WebGL / WASM 推理
              </div>
              <p className="text-[#647877]">
                浏览器端侧 WebGL GPU / WASM 本地推理（首次点击示例或分析时按需加载，不拖慢首屏）。
              </p>
            </div>

            <div className="rounded-xl border border-[#102626]/8 bg-[#f1f5f4]/80 p-3 text-xs leading-relaxed text-[#3a4b4a]">
              <div className="mb-1 flex items-center gap-1.5 font-bold text-[#0f2322]">
                <Layers className="h-3.5 w-3.5 text-[#176C6B]" />
                2D 投影与 3D 空间对照
              </div>
              <p className="text-[#647877]">
                2D 画面投影主角度与 3D <span className="font-mono text-[11px] text-[#3a4b4a]">worldLandmarks</span> 空间参考结合，支持短视频逐帧抽帧与原图滑帘对照。
              </p>
            </div>

            <div className="rounded-xl border border-[#102626]/8 bg-[#f1f5f4]/80 p-3 text-xs leading-relaxed text-[#3a4b4a]">
              <div className="mb-1 flex items-center gap-1.5 font-bold text-[#0f2322]">
                <ShieldAlert className="h-3.5 w-3.5 text-[#C4633F]" />
                时序扩展与临床声明
              </div>
              <p className="text-[#647877]">
                当前为版本 A（照片/视频离线帧分析），引擎已预留 <span className="font-mono text-[11px] text-[#3a4b4a]">VIDEO</span> 时序接口支持未来演进版本 B 实时摄像头追踪；AI 辅助测量参考，不替代临床评分与疼痛判断。
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
