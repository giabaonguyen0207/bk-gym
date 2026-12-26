import { AlertTriangle, X } from 'lucide-react';
import { useState } from 'react';
import { Layout, type TabId } from './components/Layout';
import { NutritionTab } from './components/NutritionTab';
import { ProgressTab } from './components/ProgressTab';
import { ScheduleTab } from './components/ScheduleTab';
import { TodayTab } from './components/TodayTab';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { useBrowserReminders } from './hooks/useBrowserReminders';

function AppShell() {
  const { state, todayStr, recoveredFromError } = useAppState();
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [activeWorkoutId, setActiveWorkoutId] = useState<string | null>(null);
  const [dismissedRecoveryBanner, setDismissedRecoveryBanner] = useState(false);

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

  const hideMobileNav = activeTab === 'schedule' && activeWorkoutId !== null;

  return (
    <Layout
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      hideMobileNav={hideMobileNav}
    >
      {recoveredFromError && !dismissedRecoveryBanner && (
        <div
          role="alert"
          className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/15 p-4 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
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
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-amber-800 dark:text-amber-200 hover:bg-amber-500/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {activeTab === 'today' && (
        <TodayTab
          onStartWorkout={handleStartWorkout}
          onNavigateTab={setActiveTab}
        />
      )}
      {activeTab === 'schedule' && (
        <ScheduleTab
          activeWorkoutId={activeWorkoutId}
          onStartWorkout={handleStartWorkout}
          onExitWorkout={handleExitWorkout}
          reminderControl={reminderControl}
        />
      )}
      {activeTab === 'nutrition' && <NutritionTab />}
      {activeTab === 'progress' && <ProgressTab />}
    </Layout>
  );
}

/** Root application component wrapping BK Gym Coach in AppStateProvider. */
export function App() {
  return (
    <AppStateProvider>
      <AppShell />
    </AppStateProvider>
  );
}

export default App;
