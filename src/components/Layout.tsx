import {
  CalendarDays,
  Home,
  Moon,
  Sun,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { BkCrestIcon } from './BkCrestIcon';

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

/** Responsive app shell with HCMUT crest branding, 1-tap theme toggle, sidebar, and safe-area mobile bar. */
export function Layout({
  activeTab,
  onChangeTab,
  hideMobileNav = false,
  theme = 'dark',
  onToggleTheme,
  children,
}: {
  activeTab: TabId;
  onChangeTab: (tab: TabId) => void;
  hideMobileNav?: boolean;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  children: ReactNode;
}) {
  const isDark = theme === 'dark';
  const themeToggleLabel = isDark
    ? 'Chuyển sang giao diện Sáng'
    : 'Chuyển sang giao diện Tối';

  return (
    <div className="app-canvas min-h-screen text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-64 md:flex-col border-r border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#0B1222]/95 backdrop-blur-xl">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#030391]/10 dark:bg-[#1488DB]/15 ring-1 ring-[#1488DB]/35 transition-transform duration-200 hover:-translate-y-0.5 hover:scale-105">
            <BkCrestIcon className="h-10 w-10" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-2xl font-extrabold uppercase leading-none tracking-wide text-slate-900 dark:text-white">
              BK Gym Coach
            </p>
            <p className="mt-1 inline-flex items-center rounded-full bg-[#1488DB]/12 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#030391] dark:text-[#38BDF8]">
              BK TP.HCM • K25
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
                className={`group flex w-full min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all duration-150 ${
                  isActive
                    ? 'bg-gradient-to-r from-[#1488DB]/15 to-orange-500/15 text-slate-950 dark:text-white border border-[#1488DB]/35 shadow-xs'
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

        <div className="space-y-3 border-t border-slate-200/80 dark:border-slate-800/80 px-4 py-4">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={themeToggleLabel}
              className="group flex w-full min-h-[44px] cursor-pointer items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/80 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#1488DB]/50 active:scale-[0.98] transition-all duration-150"
            >
              <span className="inline-flex items-center gap-2">
                {isDark ? (
                  <Sun
                    className="h-4 w-4 text-amber-400 transition-transform duration-300 group-hover:rotate-12 group-active:scale-90"
                    aria-hidden={true}
                  />
                ) : (
                  <Moon
                    className="h-4 w-4 text-[#030391] transition-transform duration-300 group-hover:-rotate-12 group-active:scale-90"
                    aria-hidden={true}
                  />
                )}
                <span>{isDark ? 'Chế độ Sáng' : 'Chế độ Tối'}</span>
              </span>
              <span className="rounded-full bg-slate-200/80 dark:bg-slate-800 px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-600 dark:text-slate-300">
                {isDark ? 'Tối' : 'Sáng'}
              </span>
            </button>
          )}
          <div className="rounded-xl border border-[#1488DB]/25 bg-[#1488DB]/10 px-3 py-2">
            <p className="text-[11px] font-bold text-[#030391] dark:text-[#38BDF8]">
              52 Tuần • Offline PWA
            </p>
          </div>
        </div>
      </aside>

      {/* Compact Mobile Sticky Header */}
      {!hideMobileNav && (
        <header className="md:hidden sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0B1222]/90 backdrop-blur-xl pt-safe">
          <div className="flex h-14 items-center justify-between px-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <BkCrestIcon className="h-8 w-8 shrink-0" />
              <span className="font-display text-xl font-extrabold uppercase leading-none tracking-wide text-slate-900 dark:text-white truncate">
                BK Gym Coach
              </span>
              <span className="shrink-0 rounded-full bg-[#1488DB]/15 px-2 py-0.5 text-[10px] font-bold text-[#030391] dark:text-[#38BDF8]">
                BK
              </span>
            </div>
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={themeToggleLabel}
                className="group flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#1488DB]/50 active:scale-90 transition-all duration-150"
              >
                {isDark ? (
                  <Sun
                    className="h-4.5 w-4.5 text-amber-400 transition-transform duration-300 group-hover:rotate-12"
                    aria-hidden={true}
                  />
                ) : (
                  <Moon
                    className="h-4.5 w-4.5 text-[#030391] transition-transform duration-300 group-hover:-rotate-12"
                    aria-hidden={true}
                  />
                )}
              </button>
            )}
          </div>
        </header>
      )}

      {/* Main Content Container */}
      <div className="md:pl-64">
        <main
          className={`mx-auto max-w-5xl px-4 ${
            hideMobileNav
              ? 'pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-8'
              : 'pt-3 md:pt-[calc(2rem+env(safe-area-inset-top,0px))] pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))]'
          } md:px-8 md:pb-8`}
        >
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      {!hideMobileNav && (
        <nav
          aria-label="Điều hướng di động"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200/90 dark:border-slate-800/90 bg-white/92 dark:bg-[#0B1222]/94 backdrop-blur-xl pb-safe shadow-[0_-8px_24px_-12px_rgba(3,3,145,0.16)] dark:shadow-[0_-10px_30px_-12px_rgba(0,0,0,0.8)]"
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
                  className={`tap-target relative flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition-all duration-150 ${
                    isActive
                      ? 'bg-[#1488DB]/12 dark:bg-orange-500/15 text-[#030391] dark:text-orange-400'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {isActive && (
                    <span
                      className="animate-pop absolute top-0.5 h-0.5 w-6 rounded-full bg-orange-500"
                      aria-hidden={true}
                    />
                  )}
                  <Icon
                    className={`h-5 w-5 transition-transform duration-200 ${
                      isActive ? 'scale-110 -translate-y-0.5' : ''
                    }`}
                    aria-hidden={true}
                  />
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
