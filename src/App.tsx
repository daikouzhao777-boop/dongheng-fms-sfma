import { Suspense, lazy, useEffect, useState } from 'react';
import { clearAuthSession, getStoredCoach, getStoredToken, api } from './lib/api';
import { Navbar } from './components/Navbar';
import { PhonePreviewProvider, usePhonePreview } from './components/PhonePreviewShell';
import type { Coach } from './types';

const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const MemberDetailPage = lazy(() =>
  import('./pages/MemberDetailPage').then((m) => ({ default: m.MemberDetailPage }))
);
const FmsAssessmentPage = lazy(() =>
  import('./pages/FmsAssessmentPage').then((m) => ({ default: m.FmsAssessmentPage }))
);
const SfmaAssessmentPage = lazy(() =>
  import('./pages/SfmaAssessmentPage').then((m) => ({ default: m.SfmaAssessmentPage }))
);
const ReportPage = lazy(() =>
  import('./pages/ReportPage').then((m) => ({ default: m.ReportPage }))
);
const GuidesPage = lazy(() =>
  import('./pages/GuidesPage').then((m) => ({ default: m.GuidesPage }))
);
const PoseLabPage = lazy(() =>
  import('./pages/PoseLabPage').then((m) => ({ default: m.PoseLabPage }))
);

function getCurrentRoute() {
  const raw = window.location.hash || '#/';
  return raw.startsWith('#') ? raw.slice(1) : raw;
}

const PageChunkFallback = () => (
  <div className="flex min-h-[260px] flex-1 items-center justify-center text-xs font-medium text-[#647877]">
    正在载入模块...
  </div>
);

function AppContent() {
  const { isFramedDesktop, isMobileUi } = usePhonePreview();
  const [route, setRoute] = useState<string>(getCurrentRoute);
  const [coach, setCoach] = useState<Coach | null>(() => getStoredCoach());
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    const onHashChange = () => setRoute(getCurrentRoute());
    const onAuthExpired = () => {
      clearAuthSession();
      setCoach(null);
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('auth-expired', onAuthExpired);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('auth-expired', onAuthExpired);
    };
  }, []);

  useEffect(() => {
    const verify = async () => {
      const token = getStoredToken();
      if (!token) {
        setCoach(null);
        setCheckingAuth(false);
        return;
      }
      try {
        const res = await api.me();
        setCoach(res.coach);
      } catch {
        clearAuthSession();
        setCoach(null);
      } finally {
        setCheckingAuth(false);
      }
    };
    verify();
  }, []);

  const navigate = (hash: string) => {
    window.location.hash = hash;
    setRoute(hash.startsWith('#') ? hash.slice(1) : hash);
  };

  const shareMatch = route.match(/^\/share\/([^/]+)$/);
  if (shareMatch) {
    const shareView = (
      <Suspense fallback={<PageChunkFallback />}>
        <ReportPage mode="share" shareToken={shareMatch[1]} />
      </Suspense>
    );
    if (isFramedDesktop) {
      return (
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-clip bg-[#eef3f2] print:overflow-visible print:bg-white">
          {shareView}
        </div>
      );
    }
    return shareView;
  }

  const isPoseLab = route === '/pose-lab';
  if (!coach && isPoseLab) {
    const guestPoseLab = (
      <Suspense fallback={<PageChunkFallback />}>
        <PoseLabPage isGuest onNavigate={navigate} />
      </Suspense>
    );
    if (isFramedDesktop) {
      return (
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-clip bg-[#050c0c]">
          {guestPoseLab}
        </div>
      );
    }
    return <div className="min-h-[100dvh] bg-[#050c0c]">{guestPoseLab}</div>;
  }

  if (checkingAuth) {
    return (
      <div className="flex min-h-[240px] flex-1 items-center justify-center text-sm text-[#647877]">
        正在加载动衡工作台...
      </div>
    );
  }

  if (!coach) {
    const loginView = (
      <Suspense fallback={<PageChunkFallback />}>
        <LoginPage
          onOpenPoseLab={() => navigate('#/pose-lab')}
          onSuccess={(c) => {
            setCoach(c);
            if (route === '/login' || route === '/pose-lab' || !route) navigate('#/');
          }}
        />
      </Suspense>
    );
    if (isFramedDesktop) {
      return (
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-clip bg-[#eef3f2]">
          {loginView}
        </div>
      );
    }
    return loginView;
  }

  const handleLogout = () => {
    clearAuthSession();
    setCoach(null);
    navigate('#/login');
  };

  const renderPage = () => {
    const memberMatch = route.match(/^\/members\/([^/]+)$/);
    if (memberMatch) {
      return <MemberDetailPage memberId={memberMatch[1]} onNavigate={navigate} />;
    }

    const fmsMatch = route.match(/^\/fms\/([^/]+)$/);
    if (fmsMatch) {
      return <FmsAssessmentPage assessmentId={fmsMatch[1]} onNavigate={navigate} />;
    }

    const sfmaMatch = route.match(/^\/sfma\/([^/]+)$/);
    if (sfmaMatch) {
      return <SfmaAssessmentPage assessmentId={sfmaMatch[1]} onNavigate={navigate} />;
    }

    const reportMatch = route.match(/^\/reports\/([^/]+)$/);
    if (reportMatch) {
      return <ReportPage mode="coach" assessmentId={reportMatch[1]} onNavigate={navigate} />;
    }

    if (route === '/pose-lab') {
      return <PoseLabPage onNavigate={navigate} />;
    }

    if (route === '/guides') {
      return <GuidesPage />;
    }

    return <DashboardPage onNavigate={navigate} />;
  };

  const wrappedPage = <Suspense fallback={<PageChunkFallback />}>{renderPage()}</Suspense>;

  if (isFramedDesktop) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col bg-[#eef3f2] print:bg-white">
        <main className="no-scrollbar min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-clip pb-[100px] print:overflow-visible print:pb-0">
          {wrappedPage}
        </main>
        <Navbar coach={coach} currentRoute={route} onNavigate={navigate} onLogout={handleLogout} />
      </div>
    );
  }

  if (isMobileUi) {
    return (
      <div className="flex min-h-[100dvh] flex-col bg-[#eef3f2] print:bg-white">
        <main className="min-w-0 flex-1 pb-[calc(env(safe-area-inset-bottom)+100px)] print:pb-0">
          {wrappedPage}
        </main>
        <Navbar coach={coach} currentRoute={route} onNavigate={navigate} onLogout={handleLogout} />
      </div>
    );
  }

  return (
    <div className="min-h-screen lg:p-4 print:p-0">
      <div className="studio-shell mx-auto flex min-h-[calc(100vh-2rem)] max-w-[1440px] flex-col overflow-hidden lg:flex-row lg:rounded-[28px]">
        <Navbar coach={coach} currentRoute={route} onNavigate={navigate} onLogout={handleLogout} />
        <main className="min-w-0 flex-1 overflow-y-auto">{wrappedPage}</main>
      </div>
    </div>
  );
}

export function App() {
  return (
    <PhonePreviewProvider>
      <AppContent />
    </PhonePreviewProvider>
  );
}

export default App;
