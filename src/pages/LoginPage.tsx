import React, { useMemo, useState } from 'react';
import { ArrowRight, Lock, User } from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { LiveCanvasCurtain } from '../components/LiveCanvasCurtain';
import { PreviewSwitchPill, usePhonePreview } from '../components/PhonePreviewShell';
import { HERO_DEEP_SQUAT_IMAGE_PATH, HERO_DEEP_SQUAT_PRESET } from '../data/poseHeroPreset';
import { api, IS_STATIC_DEMO, setAuthSession } from '../lib/api';
import { assetUrl } from '../lib/assetUrl';
import { poseEngine } from '../lib/poseEngine';
import { analyzePoseMetrics } from '../lib/poseMetrics';
import type { Coach } from '../types';

interface Props {
  onSuccess: (coach: Coach) => void;
  onOpenPoseLab?: () => void;
}

const MINIMAL_OVERLAY_OPTIONS = {
  showSkeleton: true,
  showAngles: true,
  showReferenceLines: false,
  colorByConfidence: true,
  showWatermark: false,
} as const;

export const LoginPage: React.FC<Props> = ({ onSuccess, onOpenPoseLab }) => {
  const { isMobileUi, isFramedDesktop } = usePhonePreview();
  const [username, setUsername] = useState('coach');
  const [password, setPassword] = useState('123456');
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [error, setError] = useState('');

  const heroImageUrl = useMemo(() => assetUrl(HERO_DEEP_SQUAT_IMAGE_PATH), []);
  const heroReport = useMemo(
    () =>
      analyzePoseMetrics(
        HERO_DEEP_SQUAT_PRESET.landmarks,
        HERO_DEEP_SQUAT_PRESET.worldLandmarks,
        'DEEP_SQUAT',
        1
      ),
    []
  );

  const handleOneClickDemo = async () => {
    setError('');
    setDemoLoading(true);
    try {
      const res = await api.login('coach', '123456');
      setAuthSession(res.token, res.coach);
      onSuccess(res.coach);
    } catch (err: any) {
      setAccountSheetOpen(true);
      setError(err?.message || '快捷登录未完成，请确认或使用账密登录');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(username, password);
      setAuthSession(res.token, res.coach);
      setAccountSheetOpen(false);
      onSuccess(res.coach);
    } catch (err: any) {
      setError(err?.message || '登录失败，请检查账号密码');
    } finally {
      setLoading(false);
    }
  };

  const prewarmPoseExperience = () => {
    void import('./PoseLabPage');
    poseEngine.prewarm('IMAGE');
  };

  const accountSheet = (
    <BottomSheet
      open={accountSheetOpen}
      onClose={() => {
        if (!loading) {
          setAccountSheetOpen(false);
          setError('');
        }
      }}
      title="教练账号登录"
      subtitle="默认演示账号：coach / 123456"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5 pb-1">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#3a4b4a]">教练账号</label>
          <div className="relative">
            <User className="absolute left-3.5 top-3 h-4 w-4 text-[#647877]" />
            <input
              type="text"
              aria-label="教练账号"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入账号（演示：coach）"
              className="w-full rounded-2xl border border-[#102626]/12 bg-[#f1f5f4] py-2.5 pl-10 pr-4 text-sm text-[#0f2322] outline-none transition focus:border-[#176C6B] focus:bg-white"
              required
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#3a4b4a]">登录密码</label>
          <div className="relative">
            <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#647877]" />
            <input
              type="password"
              aria-label="登录密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码（演示：123456）"
              className="w-full rounded-2xl border border-[#102626]/12 bg-[#f1f5f4] py-2.5 pl-10 pr-4 text-sm text-[#0f2322] outline-none transition focus:border-[#176C6B] focus:bg-white"
              required
            />
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="pressable flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0f2322] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#176C6B] disabled:opacity-60"
        >
          {loading ? '正在验证...' : '登录工作台'}
          <ArrowRight className="h-4 w-4" />
        </button>

        <p className="text-center text-[11px] leading-relaxed text-[#647877]">
          {IS_STATIC_DEMO
            ? '纯前端在线演示模式，新增评估与修改均保存在本机浏览器。'
            : '当前已连接本地 SQLite 工作室服务。'}
        </p>
      </form>
    </BottomSheet>
  );

  if (isMobileUi) {
    return (
      <div
        className={`flex flex-col justify-between bg-[#eef3f2] px-6 text-[#0f2322] ${
          isFramedDesktop ? 'min-h-full py-5' : 'min-h-[100dvh] py-6'
        }`}
      >
        {/* 顶部极简字标 */}
        <header className="flex items-center justify-between pt-1">
          <div className="flex items-baseline gap-2">
            <span className="text-[18px] font-bold tracking-tight text-[#0f2322]">动衡</span>
            <span className="text-[11px] font-medium tracking-wider text-[#647877]">FMS · SFMA</span>
          </div>
        </header>

        {/* 中央无界影棚互动视觉 + 极简标题 */}
        <div className="my-auto flex flex-col items-center py-3">
          <div className="w-full max-w-[300px]">
            <LiveCanvasCurtain
              variant="minimal"
              imageFit="cover"
              hideLabels
              imageSrc={heroImageUrl}
              sourceWidth={1024}
              sourceHeight={1024}
              detection={HERO_DEEP_SQUAT_PRESET}
              report={heroReport}
              overlayOptions={MINIMAL_OVERLAY_OPTIONS}
              title="过顶深蹲姿态对比"
              aspectClassName="aspect-square"
              initialPercent={52}
              animateReveal
            />
          </div>

          <div className="mt-6 space-y-1.5 text-center">
            <h1 className="text-[22px] font-bold tracking-tight text-[#0f2322]">
              动作筛查与姿态评估
            </h1>
            <p className="text-xs tracking-wide text-[#647877]">
              专业临床评估 · 端侧实时骨骼测量
            </p>
          </div>
        </div>

        {/* 底部极简拇指行动区 */}
        <div className="space-y-2.5 pb-1">
          <button
            type="button"
            disabled={demoLoading}
            onClick={() => void handleOneClickDemo()}
            className="pressable flex w-full items-center justify-center rounded-2xl bg-[#0f2322] px-5 py-3.5 text-sm font-semibold text-[#fafdfc] shadow-[0_14px_28px_-16px_rgba(15,35,34,0.45)] transition hover:bg-[#176C6B] disabled:opacity-60"
          >
            {demoLoading ? '正在进入工作台...' : '进入教练工作台'}
          </button>

          {onOpenPoseLab && (
            <button
              type="button"
              onMouseEnter={prewarmPoseExperience}
              onFocus={prewarmPoseExperience}
              onClick={onOpenPoseLab}
              className="pressable flex w-full items-center justify-center rounded-2xl border border-[#102626]/10 bg-white/85 px-5 py-3.5 text-sm font-semibold text-[#0f2322] transition hover:bg-white"
            >
              体验 AI 姿态分析
            </button>
          )}

          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={() => {
                setError('');
                setAccountSheetOpen(true);
              }}
              className="inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium text-[#647877] transition hover:text-[#0f2322]"
            >
              使用其他账号登录
            </button>
          </div>
        </div>

        {accountSheet}
      </div>
    );
  }

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#eef3f2] p-6 sm:p-10">
      <div className="grid w-full max-w-[940px] grid-cols-12 items-center overflow-hidden rounded-[32px] border border-[#102626]/7 bg-[#f8fbfa] p-6 shadow-[0_32px_80px_-42px_rgba(15,35,34,0.16)] sm:p-8">
        {/* 左侧：无界影棚画布 */}
        <div className="col-span-6">
          <div className="relative mx-auto w-full max-w-[400px]">
            <LiveCanvasCurtain
              variant="minimal"
              imageFit="cover"
              hideLabels
              imageSrc={heroImageUrl}
              sourceWidth={1024}
              sourceHeight={1024}
              detection={HERO_DEEP_SQUAT_PRESET}
              report={heroReport}
              overlayOptions={MINIMAL_OVERLAY_OPTIONS}
              title="过顶深蹲姿态对比"
              aspectClassName="aspect-square"
              initialPercent={52}
              animateReveal
            />
            <span className="pointer-events-none absolute bottom-3.5 right-3.5 rounded-full bg-white/82 px-2.5 py-1 text-[10px] font-medium text-[#3a4b4a] backdrop-blur-md">
              拖动对比骨骼
            </span>
          </div>
        </div>

        {/* 右侧：充裕呼吸留白 + 纯净操作 */}
        <div className="col-span-6 flex flex-col justify-between pl-8 pr-4">
          <div className="space-y-8">
            <div className="flex items-baseline gap-2.5">
              <span className="text-xl font-bold tracking-tight text-[#0f2322]">动衡</span>
              <span className="text-xs font-medium tracking-wider text-[#647877]">FMS · SFMA</span>
            </div>

            <div className="space-y-2.5">
              <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[#0f2322]">
                动作筛查与姿态评估
              </h1>
              <p className="text-sm leading-relaxed text-[#647877]">
                专业临床评估工作台，搭配端侧实时骨骼与角度测量。
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <button
                type="button"
                disabled={demoLoading}
                onClick={() => void handleOneClickDemo()}
                className="pressable flex w-full items-center justify-center rounded-2xl bg-[#0f2322] px-6 py-3.5 text-sm font-semibold text-[#fafdfc] shadow-[0_14px_28px_-16px_rgba(15,35,34,0.45)] transition hover:bg-[#176C6B] disabled:opacity-60"
              >
                {demoLoading ? '正在进入工作台...' : '进入教练工作台'}
              </button>

              {onOpenPoseLab && (
                <button
                  type="button"
                  onMouseEnter={prewarmPoseExperience}
                  onFocus={prewarmPoseExperience}
                  onClick={onOpenPoseLab}
                  className="pressable flex w-full items-center justify-center rounded-2xl border border-[#102626]/10 bg-white px-6 py-3.5 text-sm font-semibold text-[#0f2322] transition hover:border-[#102626]/20 hover:bg-[#f1f5f4]/60"
                >
                  体验 AI 姿态分析
                </button>
              )}
            </div>
          </div>

          <div className="mt-8 flex items-center justify-between border-t border-[#102626]/6 pt-5">
            <button
              type="button"
              onClick={() => {
                setError('');
                setAccountSheetOpen(true);
              }}
              className="text-xs font-medium text-[#647877] transition hover:text-[#0f2322]"
            >
              使用其他账号登录
            </button>
            <PreviewSwitchPill compact />
          </div>
        </div>
      </div>

      {accountSheet}
    </div>
  );
};
