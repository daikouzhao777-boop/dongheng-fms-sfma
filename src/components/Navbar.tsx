import React, { useState } from 'react';
import { Activity, BookOpen, LayoutDashboard, LogOut, RotateCcw, ScanLine, ShieldCheck, User } from 'lucide-react';
import type { Coach } from '../types';
import { IS_STATIC_DEMO, resetStaticDemoData } from '../lib/api';
import { BottomSheet } from './BottomSheet';
import { PreviewSwitchPill, usePhonePreview } from './PhonePreviewShell';

interface Props {
  coach: Coach;
  currentRoute: string;
  onNavigate: (hash: string) => void;
  onLogout: () => void;
}

export const Navbar: React.FC<Props> = ({ coach, currentRoute, onNavigate, onLogout }) => {
  const { isMobileUi, isFramedDesktop } = usePhonePreview();
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);

  const handleResetDemo = () => {
    if (window.confirm('确认重置演示数据？这会清除当前浏览器本地新增和修改的记录，恢复初始 3 位示例会员数据。')) {
      resetStaticDemoData();
      window.location.reload();
    }
  };

  const isWorkstation =
    currentRoute === '/' ||
    currentRoute.startsWith('/members') ||
    currentRoute.startsWith('/fms') ||
    currentRoute.startsWith('/sfma') ||
    currentRoute.startsWith('/reports');
  const isPoseLab = currentRoute.startsWith('/pose-lab');
  const isGuides = currentRoute.startsWith('/guides');

  if (!isMobileUi) {
    return (
      <aside className="no-print flex w-[236px] shrink-0 flex-col justify-between border-r border-[#102626]/8 bg-[#fafdfc]/85 p-5 backdrop-blur-md">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => onNavigate('#/')}
            className="pressable flex w-full items-center gap-3 text-left transition hover:opacity-85"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#176C6B] text-white shadow-sm">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-[#0f2322]">动衡评估平台</div>
              <div className="text-[11px] font-semibold text-[#176C6B]">FMS + SFMA 工作台</div>
            </div>
          </button>

          <div className="space-y-1.5">
            <div className="px-3 text-[11px] font-semibold text-[#647877]">核心导航</div>
            <button
              type="button"
              onClick={() => onNavigate('#/')}
              className={`pressable flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                isWorkstation
                  ? 'bg-[#176C6B] text-white shadow-xs'
                  : 'text-[#3a4b4a] hover:bg-[#f1f5f4]'
              }`}
            >
              <LayoutDashboard className="h-4 w-4" />
              工作台与会员
            </button>

            <button
              type="button"
              onMouseEnter={() => {
                void import('../pages/PoseLabPage');
              }}
              onClick={() => onNavigate('#/pose-lab')}
              className={`pressable flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                isPoseLab
                  ? 'bg-[#176C6B] text-white shadow-xs'
                  : 'text-[#3a4b4a] hover:bg-[#f1f5f4]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ScanLine className="h-4 w-4" />
                AI 姿态分析
              </span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  isPoseLab ? 'bg-white/20 text-white' : 'bg-[#176C6B]/12 text-[#176C6B]'
                }`}
              >
                AI
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('#/guides')}
              className={`pressable flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                isGuides
                  ? 'bg-[#176C6B] text-white shadow-xs'
                  : 'text-[#3a4b4a] hover:bg-[#f1f5f4]'
              }`}
            >
              <BookOpen className="h-4 w-4" />
              动作图鉴
            </button>
          </div>

          <div className="rounded-2xl border border-[#102626]/8 bg-[#f1f5f4] p-3.5 text-xs text-[#3a4b4a]">
            <div className="flex items-center gap-1.5 font-bold text-[#176C6B]">
              <ShieldCheck className="h-4 w-4" />
              FMS → SFMA 流转原则
            </div>
            <p className="mt-1.5 leading-relaxed text-[11px] text-[#647877]">
              先测完 7 项 FMS 并保持顺畅打分，汇总后按需点选异常项无缝进入 SFMA Breakouts 拆解。
            </p>
          </div>
        </div>

        <div className="space-y-3 border-t border-[#102626]/8 pt-4">
          <div className="px-1">
            <div className="text-sm font-bold text-[#0f2322]">{coach.display_name}</div>
            <div className="text-xs text-[#647877]">{coach.gym_name}</div>
          </div>
          <PreviewSwitchPill />
          {IS_STATIC_DEMO && (
            <button
              type="button"
              onClick={handleResetDemo}
              className="pressable flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重置演示数据
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="pressable flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#102626]/10 bg-white px-3 py-2 text-xs font-semibold text-[#3a4b4a] transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            退出登录
          </button>
        </div>
      </aside>
    );
  }

  return (
    <>
      {/* Mobile / iPhone Shell Floating Frosted-Glass Capsule TabBar */}
      <nav
        aria-label="底部主导航"
        className={`no-print ${
          isFramedDesktop
            ? 'absolute inset-x-3 bottom-4 z-30'
            : 'fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-30'
        }`}
      >
        <div className="glass-tabbar mx-auto flex max-w-[382px] items-center justify-between gap-1 rounded-[28px] p-1.5">
          <button
            type="button"
            onClick={() => onNavigate('#/')}
            className={`pressable flex min-h-[46px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[22px] px-1.5 py-1 text-[10px] font-bold leading-tight whitespace-nowrap transition-all ${
              isWorkstation
                ? 'bg-[#176C6B] text-white shadow-[0_8px_20px_-6px_rgba(23,108,107,0.55)]'
                : 'text-[#3a4b4a] hover:bg-[#102626]/5'
            }`}
          >
            <LayoutDashboard className="h-[17px] w-[17px] shrink-0" />
            <span>工作台</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('#/pose-lab')}
            className={`pressable flex min-h-[46px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[22px] px-1.5 py-1 text-[10px] font-bold leading-tight whitespace-nowrap transition-all ${
              isPoseLab
                ? 'bg-[#176C6B] text-white shadow-[0_8px_20px_-6px_rgba(23,108,107,0.55)]'
                : 'text-[#3a4b4a] hover:bg-[#102626]/5'
            }`}
          >
            <ScanLine className="h-[17px] w-[17px] shrink-0" />
            <span>AI 姿态</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('#/guides')}
            className={`pressable flex min-h-[46px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[22px] px-1.5 py-1 text-[10px] font-bold leading-tight whitespace-nowrap transition-all ${
              isGuides
                ? 'bg-[#176C6B] text-white shadow-[0_8px_20px_-6px_rgba(23,108,107,0.55)]'
                : 'text-[#3a4b4a] hover:bg-[#102626]/5'
            }`}
          >
            <BookOpen className="h-[17px] w-[17px] shrink-0" />
            <span>动作图鉴</span>
          </button>

          <button
            type="button"
            onClick={() => setProfileSheetOpen(true)}
            className={`pressable flex min-h-[46px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[22px] px-1.5 py-1 text-[10px] font-bold leading-tight whitespace-nowrap transition-all ${
              profileSheetOpen
                ? 'bg-[#176C6B] text-white shadow-[0_8px_20px_-6px_rgba(23,108,107,0.55)]'
                : 'text-[#3a4b4a] hover:bg-[#102626]/5'
            }`}
          >
            <User className="h-[17px] w-[17px] shrink-0" />
            <span>我的</span>
          </button>
        </div>
      </nav>

      {/* Coach Account & Settings Bottom Sheet */}
      <BottomSheet
        open={profileSheetOpen}
        onClose={() => setProfileSheetOpen(false)}
        title="教练账户与模式设置"
        subtitle={coach.gym_name}
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3.5 rounded-2xl border border-[#102626]/8 bg-[#f1f5f4] p-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#176C6B] text-white shadow-sm">
              <Activity className="h-6 w-6" />
            </div>
            <div>
              <div className="text-base font-extrabold text-[#0f2322]">{coach.display_name}</div>
              <div className="text-xs text-[#647877]">
                账号：{coach.username} · {coach.gym_name}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#102626]/8 bg-[#fafdfc] p-4 text-xs text-[#3a4b4a]">
            <div className="flex items-center gap-1.5 font-bold text-[#176C6B]">
              <ShieldCheck className="h-4 w-4" />
              FMS → SFMA 临床评估原则
            </div>
            <p className="mt-1.5 leading-relaxed text-[#647877]">
              完成全部 7 项 FMS 筛查与 3 项必做排除测试后，再按实际疼痛/受限部位进入 SFMA Breakouts 专项拆解树。
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <PreviewSwitchPill />
            {IS_STATIC_DEMO && (
              <button
                type="button"
                onClick={handleResetDemo}
                className="pressable flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-800 transition hover:bg-amber-100"
              >
                <RotateCcw className="h-4 w-4" />
                重置演示数据
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setProfileSheetOpen(false);
                onLogout();
              }}
              className="pressable flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700 transition hover:bg-rose-100"
            >
              <LogOut className="h-4 w-4" />
              退出当前账号
            </button>
          </div>
        </div>
      </BottomSheet>
    </>
  );
};
