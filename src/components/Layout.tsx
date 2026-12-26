import {
  CalendarDays,
  Dumbbell,
  Home,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';

export type TabId = 'today' | 'schedule' | 'nutrition' | 'progress';

type NavItem = {
  id: TabId;
  label: string;
  icon: ComponentType<{ className?: string }>;
};

const NAV_ITEMS: readonly NavItem[] = [
  { id: 'today', label: 'Hôm nay', icon: Home },
  { id: 'schedule', label: 'Lịch & Tập', icon: CalendarDays },
  { id: 'nutrition', label: 'Ăn uống', icon: Utensils },
  { id: 'progress', label: 'Tiến độ', icon: TrendingUp },
];

/** Responsive app shell with fixed desktop sidebar and safe-area mobile bottom bar. */
export function Layout({
  activeTab,
  onChangeTab,
  hideMobileNav = false,
  children,
}: {
  activeTab: TabId;
  onChangeTab: (tab: TabId) => void;
  hideMobileNav?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-64 md:flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-3 px-5 py-6 border-b border-slate-200 dark:border-slate-800">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <Dumbbell className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight">BK Gym Coach</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tập luyện &amp; Dinh dưỡng
            </p>
          </div>
        </div>

        <nav
          aria-label="Điều hướng chính"
          className="flex-1 space-y-1.5 px-3 py-4"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 border border-transparent'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 dark:border-slate-800 px-5 py-4 text-xs text-slate-500 dark:text-slate-400">
          Lộ trình 52 tuần • Offline PWA
        </div>
      </aside>

      {/* Main Content Container */}
      <div className="md:pl-64">
        <main
          className={`mx-auto max-w-5xl px-4 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] ${
            hideMobileNav
              ? 'pb-8'
              : 'pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))]'
          } md:px-8 md:pt-8 md:pb-8`}
        >
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      {!hideMobileNav && (
        <nav
          aria-label="Điều hướng di động"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur pb-safe"
        >
          <div className="grid grid-cols-4 gap-1 px-2 py-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`tap-target flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-medium transition-colors ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
