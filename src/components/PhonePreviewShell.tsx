import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';

interface PhonePreviewContextValue {
  isPhoneShell: boolean;
  isFramedDesktop: boolean;
  isMobileUi: boolean;
  viewportWidth: number;
  togglePhoneShell: (next?: boolean) => void;
  sheetDepthActive: boolean;
  setSheetDepth: (id: string, open: boolean) => void;
  portalContainer: HTMLElement | null;
}

const PhonePreviewContext = createContext<PhonePreviewContextValue>({
  isPhoneShell: false,
  isFramedDesktop: false,
  isMobileUi: false,
  viewportWidth: 1280,
  togglePhoneShell: () => {},
  sheetDepthActive: false,
  setSheetDepth: () => {},
  portalContainer: null,
});

export function usePhonePreview() {
  return useContext(PhonePreviewContext);
}

const PREVIEW_STORAGE_KEY = 'dongheng_phone_preview';

function detectInitialPhoneShell(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const p = params.get('preview');
  if (p === 'phone') {
    sessionStorage.setItem(PREVIEW_STORAGE_KEY, '1');
    return true;
  }
  if (p === 'desktop') {
    sessionStorage.removeItem(PREVIEW_STORAGE_KEY);
    return false;
  }
  return sessionStorage.getItem(PREVIEW_STORAGE_KEY) === '1';
}

export const PhonePreviewProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isPhoneShell, setIsPhoneShell] = useState<boolean>(detectInitialPhoneShell);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [openSheets, setOpenSheets] = useState<Record<string, boolean>>({});
  const [portalEl, setPortalEl] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const togglePhoneShell = useCallback((next?: boolean) => {
    setIsPhoneShell((prev) => {
      const target = typeof next === 'boolean' ? next : !prev;
      try {
        if (target) sessionStorage.setItem(PREVIEW_STORAGE_KEY, '1');
        else sessionStorage.removeItem(PREVIEW_STORAGE_KEY);

        const url = new URL(window.location.href);
        if (target) url.searchParams.set('preview', 'phone');
        else url.searchParams.delete('preview');
        window.history.replaceState({}, '', url.toString());
      } catch {
        // Ignore history errors in restricted frames
      }
      return target;
    });
  }, []);

  const setSheetDepth = useCallback((id: string, open: boolean) => {
    setOpenSheets((prev) => {
      const exists = Boolean(prev[id]);
      if (exists === open) return prev;
      const next = { ...prev };
      if (open) next[id] = true;
      else delete next[id];
      return next;
    });
  }, []);

  const isFramedDesktop = isPhoneShell && viewportWidth >= 640;
  const isMobileUi = isPhoneShell || viewportWidth < 1024;
  const sheetDepthActive = Object.keys(openSheets).length > 0;
  const portalContainer = isFramedDesktop ? portalEl : typeof document !== 'undefined' ? document.body : null;

  const value = useMemo(
    () => ({
      isPhoneShell,
      isFramedDesktop,
      isMobileUi,
      viewportWidth,
      togglePhoneShell,
      sheetDepthActive,
      setSheetDepth,
      portalContainer,
    }),
    [isPhoneShell, isFramedDesktop, isMobileUi, viewportWidth, togglePhoneShell, sheetDepthActive, setSheetDepth, portalContainer]
  );

  return (
    <PhonePreviewContext.Provider value={value}>
      <PhoneFrameCanvas setPortalEl={setPortalEl}>{children}</PhoneFrameCanvas>
    </PhonePreviewContext.Provider>
  );
};

function useLiveClock() {
  const [clock, setClock] = useState(() => new Date().toTimeString().slice(0, 5));
  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(new Date().toTimeString().slice(0, 5));
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);
  return clock;
}

const PhoneFrameCanvas: React.FC<{
  setPortalEl: (el: HTMLDivElement | null) => void;
  children: React.ReactNode;
}> = ({ setPortalEl, children }) => {
  const { isFramedDesktop, isMobileUi, togglePhoneShell, sheetDepthActive } = usePhonePreview();
  const clock = useLiveClock();

  if (isFramedDesktop) {
    return (
      <div
        className="no-print-frame relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden px-4 py-4 print:block print:min-h-0 print:bg-white print:p-0"
        style={{
          background:
            'radial-gradient(900px 620px at 20% 10%, rgba(23,108,107,0.14), transparent 60%), radial-gradient(720px 520px at 85% 90%, rgba(196,99,63,0.10), transparent 60%), #dce5e3',
        }}
      >
        {/* Top Floating Preview Controls */}
        <div className="no-print mb-3 flex flex-wrap items-center justify-center gap-2 rounded-full border border-[#102626]/10 bg-white/80 px-3.5 py-1.5 text-xs shadow-sm backdrop-blur-md">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0f2322]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            iPhone 16 Pro 实时预览
          </span>
          <span className="text-[#102626]/20">|</span>
          <span className="text-[11px] text-[#647877]">支持拖拽抽屉 · 搓擦趋势图 · 3D 翻面</span>
          <button
            type="button"
            onClick={() => togglePhoneShell(false)}
            className="ml-1 inline-flex items-center gap-1 rounded-full bg-[#176C6B] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#125655]"
          >
            <Monitor className="h-3 w-3" />
            退出手机框
          </button>
        </div>

        {/* Titanium iPhone 16 Pro Shell */}
        <div
          className="phone-device-frame relative flex h-[min(864px,calc(100vh-88px))] w-[406px] max-w-full flex-col overflow-hidden rounded-[48px] bg-[#eef3f2] print:h-auto print:w-full print:overflow-visible print:rounded-none print:bg-white"
          style={{
            boxShadow:
              '0 44px 100px -28px rgba(15, 35, 34, 0.42), 0 0 0 1.5px rgba(255, 255, 255, 0.55) inset, 0 0 0 10px #1f2726, 0 0 0 12px #7c8987',
          }}
        >
          {/* Fake iOS Status Bar with Dynamic Island */}
          <div className="no-print relative z-20 flex h-[48px] shrink-0 items-center justify-between bg-[#eef3f2]/88 px-7 pt-2 text-[12.5px] font-semibold text-[#0f2322] backdrop-blur-md select-none">
            <span className="tabular-nums tracking-tight">{clock}</span>
            {/* Dynamic Island */}
            <div
              className="pointer-events-none absolute left-1/2 top-2.5 h-[28px] w-[112px] -translate-x-1/2 rounded-full bg-[#090d0d]"
              aria-hidden="true"
            >
              <div className="absolute right-3 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-[#122026] ring-1 ring-white/10" />
            </div>
            {/* Signal / Wifi / Battery */}
            <div className="flex items-center gap-1.5 text-[#0f2322]" aria-hidden="true">
              <svg width="16" height="11" viewBox="0 0 16 11" fill="currentColor">
                <rect x="0" y="7" width="2.6" height="4" rx="0.8" />
                <rect x="4" y="5" width="2.6" height="6" rx="0.8" />
                <rect x="8" y="2.5" width="2.6" height="8.5" rx="0.8" />
                <rect x="12" y="0" width="2.6" height="11" rx="0.8" />
              </svg>
              <svg width="14" height="11" viewBox="0 0 16 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M1.5 4.2a9.8 9.8 0 0 1 13 0" />
                <path d="M4.2 7a6 6 0 0 1 7.6 0" />
                <circle cx="8" cy="10" r="1.2" fill="currentColor" stroke="none" />
              </svg>
              <svg width="22" height="11" viewBox="0 0 24 12" fill="none">
                <rect x="0.8" y="1" width="19" height="10" rx="2.8" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.45" />
                <rect x="2.4" y="2.6" width="15.8" height="6.8" rx="1.6" fill="currentColor" />
                <path d="M21 4.2v3.6a1.4 1.4 0 0 0 0-3.6Z" fill="currentColor" fillOpacity="0.45" />
              </svg>
            </div>
          </div>

          {/* App Surface with Apple Sheet Depth Recession */}
          <div
            className={`phone-depth-stage relative flex min-h-0 flex-1 flex-col transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              sheetDepthActive ? 'scale-[0.955] brightness-[0.94] blur-[2px] rounded-[24px] overflow-hidden' : ''
            }`}
          >
            {children}
          </div>

          {/* Home Indicator */}
          <div className="no-print pointer-events-none absolute inset-x-0 bottom-1.5 z-40 flex justify-center">
            <div className="h-[4.5px] w-32 rounded-full bg-[#0f2322]/22" />
          </div>

          {/* Scoped Portal Mount for BottomSheets inside the Phone Screen */}
          <div
            ref={setPortalEl}
            className="pointer-events-none absolute inset-0 z-50 overflow-hidden rounded-[48px]"
          />
        </div>
      </div>
    );
  }

  // Real Mobile Viewport or Desktop Widescreen Mode
  return (
    <div
      className={`min-h-screen transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isMobileUi && sheetDepthActive ? 'scale-[0.97] brightness-[0.95]' : ''
      }`}
    >
      {children}
    </div>
  );
};

export const PreviewSwitchPill: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isPhoneShell, togglePhoneShell } = usePhonePreview();
  return (
    <button
      type="button"
      onClick={() => togglePhoneShell()}
      className={`pressable inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#102626]/10 bg-white px-3 py-2 text-xs font-semibold text-[#176C6B] transition hover:border-[#176C6B]/30 hover:bg-[#176C6B]/6 ${
        compact ? 'px-2.5 py-1.5' : 'w-full'
      }`}
    >
      {isPhoneShell ? <Monitor className="h-3.5 w-3.5" /> : <Smartphone className="h-3.5 w-3.5" />}
      {isPhoneShell ? '切换电脑宽屏模式' : '打开 iPhone 实时预览'}
    </button>
  );
};
