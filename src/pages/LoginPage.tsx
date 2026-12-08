import React, { useState } from 'react';
import { Activity, ArrowRight, CheckCircle2, Lock, ScanLine, Sparkles, User } from 'lucide-react';
import { api, IS_STATIC_DEMO, setAuthSession } from '../lib/api';
import { PreviewSwitchPill, usePhonePreview } from '../components/PhonePreviewShell';
import type { Coach } from '../types';

interface Props {
  onSuccess: (coach: Coach) => void;
  onOpenPoseLab?: () => void;
}

export const LoginPage: React.FC<Props> = ({ onSuccess, onOpenPoseLab }) => {
  const { isMobileUi, isFramedDesktop } = usePhonePreview();
  const [username, setUsername] = useState('coach');
  const [password, setPassword] = useState('123456');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(username, password);
      setAuthSession(res.token, res.coach);
      onSuccess(res.coach);
    } catch (err: any) {
      setError(err?.message || '登录失败，请检查账号密码');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = () => {
    setUsername('coach');
    setPassword('123456');
    setError('');
  };

  return (
    <div
      className={`flex items-center justify-center bg-[#eef3f2] ${
        isFramedDesktop ? 'min-h-full p-4' : 'min-h-[100dvh] p-4'
      }`}
    >
      <div
        className={`grid w-full overflow-hidden rounded-[26px] border border-[#102626]/10 bg-[#fafdfc] shadow-[0_32px_70px_-42px_rgba(15,35,34,0.32)] ${
          isMobileUi ? 'max-w-md grid-cols-1' : 'max-w-4xl md:grid-cols-5'
        }`}
      >
        <div
          className={`studio-dark-hero flex flex-col justify-between text-white ${
            isMobileUi ? 'p-5' : 'p-8 md:col-span-2'
          }`}
        >
          <div>
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/12">
              <Activity className="h-5 w-5 text-[#2FD3C5]" />
            </div>
            <h1 className={`font-bold tracking-tight ${isMobileUi ? 'mt-3 text-xl' : 'mt-5 text-2xl'}`}>
              动衡评估平台
            </h1>
            <p className={`mt-1.5 leading-relaxed text-teal-100/85 ${isMobileUi ? 'text-xs' : 'text-sm'}`}>
              专为健身教练与体能康复工作室打造的 FMS + SFMA 一体化动作筛查与诊断工作台。
            </p>
          </div>

          {!isMobileUi && (
            <ul className="mt-8 space-y-3 text-sm text-teal-50/95">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2FD3C5]" />
                <span>7 维动态雷达图实时对比历史复测提升</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2FD3C5]" />
                <span>正背面人体热力模型直观定位疼痛与障碍区</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2FD3C5]" />
                <span>FMS 完测后按需转入 SFMA Breakouts 拆解树</span>
              </li>
            </ul>
          )}
        </div>

        <div className={isMobileUi ? 'p-5' : 'p-8 sm:p-10 md:col-span-3'}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#0f2322] sm:text-xl">教练工作台登录</h2>
            <button
              type="button"
              onClick={fillDemo}
              className="pressable inline-flex items-center gap-1 rounded-full bg-[#176C6B]/10 px-3 py-1 text-xs font-semibold text-[#176C6B] transition hover:bg-[#176C6B]/15"
            >
              <Sparkles className="h-3.5 w-3.5" />
              演示账号
            </button>
          </div>
          <p className="mt-1 text-xs text-[#647877] sm:text-sm">登录后即可管理会员档案、开展现场评测与生成只读报告。</p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3a4b4a]">教练账号</label>
              <div className="relative">
                <User className="absolute left-3 top-3 h-4 w-4 text-[#647877]" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="请输入账号（演示：coach）"
                  className="w-full rounded-xl border border-[#102626]/12 bg-[#f1f5f4] py-2.5 pl-10 pr-4 text-sm text-[#0f2322] outline-none transition focus:border-[#176C6B] focus:bg-white"
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3a4b4a]">登录密码</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-[#647877]" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入密码（演示：123456）"
                  className="w-full rounded-xl border border-[#102626]/12 bg-[#f1f5f4] py-2.5 pl-10 pr-4 text-sm text-[#0f2322] outline-none transition focus:border-[#176C6B] focus:bg-white"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#176C6B] px-5 py-3 text-sm font-semibold text-white shadow-[0_8px_22px_-6px_rgba(23,108,107,0.45)] transition hover:bg-[#125655] disabled:opacity-60"
            >
              {loading ? '正在登录...' : '进入工作台'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-4 space-y-3">
            {onOpenPoseLab && (
              <button
                type="button"
                onClick={onOpenPoseLab}
                className="pressable group flex w-full items-center justify-between gap-2 rounded-xl border border-[#176C6B]/25 bg-[#176C6B]/6 px-3.5 py-2.5 text-left transition hover:border-[#176C6B]/45 hover:bg-[#176C6B]/12"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#176C6B]/12 text-[#176C6B]">
                    <ScanLine className="h-4 w-4" />
                  </span>
                  <span className={`font-semibold leading-snug text-[#176C6B] ${isMobileUi ? 'text-xs' : 'text-sm'}`}>
                    免登录体验 AI 姿态分析（MediaPipe）
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#176C6B] transition-transform group-hover:translate-x-0.5" />
              </button>
            )}

            <div className="rounded-xl border border-[#102626]/8 bg-[#f1f5f4] p-3.5 text-xs text-[#3a4b4a]">
              <div className="font-bold text-[#0f2322]">演示工作室预置数据</div>
              <div className="mt-1 leading-relaxed text-[#647877]">
                账号：<span className="font-mono font-semibold text-[#176C6B]">coach</span> / 密码：
                <span className="font-mono font-semibold text-[#176C6B]">123456</span>，预置林致远、苏婉清与张浩然档案。
                {IS_STATIC_DEMO && (
                  <p className="mt-1.5 font-medium text-[#176C6B]">
                    当前为 GitHub Pages 纯前端在线演示版，您的新增与修改仅保存在本机浏览器本地存储中。
                  </p>
                )}
              </div>
            </div>
            {!isMobileUi && <PreviewSwitchPill />}
          </div>
        </div>
      </div>
    </div>
  );
};
