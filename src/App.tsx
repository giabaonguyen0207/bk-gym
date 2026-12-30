import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { Layout, type TabId } from './components/Layout';
import { NutritionTab } from './components/NutritionTab';
import { ProgressTab } from './components/ProgressTab';
import { ScheduleTab } from './components/ScheduleTab';
import { TodayTab } from './components/TodayTab';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { useBrowserReminders } from './hooks/useBrowserReminders';
import { STORAGE_KEY } from './types/domain';

type ErrorBoundaryState = {
  hasError: boolean;
  errorMessage: string | null;
};

export class AppErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || null,
    };
  }

  componentDidCatch(_error: Error, _errorInfo: ErrorInfo): void {
    // Error UI provides safe reload or local-data reset recovery.
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetAndReload = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage removal errors in restricted environments
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="app-canvas flex min-h-screen items-center justify-center px-4 py-8 text-slate-900 dark:text-slate-100">
          <div
            role="alert"
            className="card-surface w-full max-w-md space-y-4 border-rose-500/40 p-6"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
                <AlertTriangle className="h-5 w-5" aria-hidden={true} />
              </div>
              <div className="space-y-1">
                <h1 className="font-display text-xl font-bold uppercase tracking-wide">
                  Đã xảy ra lỗi ngoài ý muốn
                </h1>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Ứng dụng gặp sự cố khi hiển thị dữ liệu. Bạn có thể tải lại
                  trang để thử tiếp tục, hoặc đặt lại dữ liệu cục bộ về mặc định
                  nếu lỗi vẫn lặp lại.
                </p>
                {this.state.errorMessage && (
                  <p className="rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300 break-words">
                    {this.state.errorMessage}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="btn-success min-h-[44px] flex-1 rounded-xl px-4 py-2 text-xs"
              >
                Tải lại trang
              </button>
              <button
                type="button"
                onClick={this.handleResetAndReload}
                className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300 transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden={true} />
                Đặt lại dữ liệu
              </button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}

function AppShell() {
  const { state, todayStr, recoveredFromError, actions } = useAppState();
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [activeWorkoutId, setActiveWorkoutId] = useState<string | null>(null);
  const [dismissedRecoveryBanner, setDismissedRecoveryBanner] = useState(false);

  useEffect(() => {
    window.scrollTo?.({ top: 0 });
  }, [activeTab]);

  const reminderControl = useBrowserReminders(
    state.schedule,
    state.uiPreferences.browserNotificationsEnabled,
    todayStr,
  );

  const handleStartWorkout = (templateId: string) => {
    setActiveWorkoutId(templateId);
    setActiveTab('schedule');
  };

  const handleExitWorkout = () => {
    setActiveWorkoutId(null);
  };

  const handleToggleTheme = () => {
    actions.setTheme(state.uiPreferences.theme === 'dark' ? 'light' : 'dark');
  };

  const hideMobileNav = activeTab === 'schedule' && activeWorkoutId !== null;

  return (
    <Layout
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      hideMobileNav={hideMobileNav}
      theme={state.uiPreferences.theme}
      onToggleTheme={handleToggleTheme}
    >
      {recoveredFromError && !dismissedRecoveryBanner && (
        <div
          role="alert"
          className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/15 p-4 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden={true}
            />
            <div>
              <p className="font-bold">
                Dữ liệu cục bộ bị lỗi đã được khôi phục về mặc định
              </p>
              <p className="mt-0.5 opacity-90">
                Trình duyệt phát hiện dữ liệu lưu trữ không hợp lệ nên ứng dụng
                đã đặt lại an toàn. Nếu có tệp sao lưu <code>.json</code>, bạn
                có thể nhập lại trong tab Tiến độ.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng thông báo khôi phục"
            onClick={() => setDismissedRecoveryBanner(true)}
            className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl text-amber-800 dark:text-amber-200 hover:bg-amber-500/20 transition-colors"
          >
            <X className="h-4 w-4" aria-hidden={true} />
          </button>
        </div>
      )}

      {activeTab === 'today' && (
        <div key="today" className="animate-enter">
          <TodayTab
            onStartWorkout={handleStartWorkout}
            onNavigateTab={setActiveTab}
          />
        </div>
      )}
      {(activeTab === 'schedule' || activeWorkoutId !== null) && (
        <div className={activeTab === 'schedule' ? 'animate-enter' : 'hidden'}>
          <ScheduleTab
            activeWorkoutId={activeWorkoutId}
            onStartWorkout={handleStartWorkout}
            onExitWorkout={handleExitWorkout}
            reminderControl={reminderControl}
          />
        </div>
      )}
      {activeTab === 'nutrition' && (
        <div key="nutrition" className="animate-enter">
          <NutritionTab />
        </div>
      )}
      {activeTab === 'progress' && (
        <div key="progress" className="animate-enter">
          <ProgressTab />
        </div>
      )}
    </Layout>
  );
}

/** Root application component wrapping BK Gym Coach in AppStateProvider and AppErrorBoundary. */
export function App() {
  return (
    <AppErrorBoundary>
      <AppStateProvider>
        <AppShell />
      </AppStateProvider>
    </AppErrorBoundary>
  );
}

export default App;
