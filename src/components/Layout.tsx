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
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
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
    <div className="app-canvas min-h-screen text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-64 md:flex-col border-r border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#0D1424]/95 backdrop-blur-xl">
        <div className="flex items-center gap-3 px-5 py-6 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-400 text-slate-950 shadow-lg shadow-orange-500/25">
            <Dumbbell className="h-5 w-5" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <p className="font-display text-2xl font-extrabold uppercase leading-none tracking-wide text-slate-900 dark:text-white">
              BK Gym Coach
            </p>
            <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              Tập luyện &amp; Dinh dưỡng
            </p>
          </div>
        </div>

        <nav
          aria-label="Điều hướng chính"
          className="flex-1 space-y-1.5 px-3 py-5"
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
                className={`group flex w-full min-h-[46px] cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all duration-150 ${
                  isActive
                    ? 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border border-orange-500/35 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                    isActive
                      ? 'bg-orange-500 text-slate-950 shadow-sm shadow-orange-500/30'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200/80 dark:border-slate-800/80 px-5 py-4">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5">
            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              Lộ trình 52 tuần
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
              Hoạt động ngoại tuyến • Lưu cục bộ
            </p>
          </div>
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
          className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200/90 dark:border-slate-800/90 bg-white/90 dark:bg-[#0D1424]/92 backdrop-blur-xl pb-safe shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.18)] dark:shadow-[0_-8px_28px_-12px_rgba(0,0,0,0.7)]"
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
                  className={`tap-target flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition-all duration-150 ${
                    isActive
                      ? 'bg-orange-500/15 text-orange-700 dark:text-orange-400'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden={true} />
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
