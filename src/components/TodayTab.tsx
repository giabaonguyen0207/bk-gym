import {
  AlarmClock,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Droplets,
  Dumbbell,
  Flame,
  Moon,
  PauseCircle,
  Play,
  Plus,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import {
  EXERCISES_BY_ID,
  PHASE_DEFINITIONS,
  WORKOUT_TEMPLATES_BY_ID,
} from '../data/exercises';
import { FOODS } from '../data/foods';
import {
  evaluateEndOfDay,
  isValidTimeHhMm,
  recommendSleepSchedule,
  type EndOfDayPillarStatus,
} from '../lib/dailyWellness';
import {
  evaluateDailyNutrition,
  recommendSmartBoosters,
  summarizeDailyNutrition,
} from '../lib/nutritionCalculator';
import { getFoodVisual } from '../lib/foodVisuals';
import {
  computeStreaks,
  getEffectiveTrainingWeekNumber,
  getPhaseAdvancePrompt,
  isWeekPaused,
  resolveWorkoutForDate,
  shouldSuggestDeload,
} from '../lib/scheduleEngine';
import type { FoodItem, NutritionLogEntry, NutritionStatus } from '../types/domain';
import { BkCrestIcon } from './BkCrestIcon';
import type { TabId } from './Layout';

const STATUS_BADGE_CLASSES: Record<NutritionStatus, string> = {
  under:
    'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35',
  low_protein_high_cal:
    'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35',
  on_target:
    'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  over: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35',
};

const PILLAR_STATUS_BADGE: Record<
  EndOfDayPillarStatus,
  { label: string; className: string }
> = {
  pass: {
    label: 'Đạt',
    className:
      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  },
  partial: {
    label: 'Gần đạt',
    className:
      'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35',
  },
  miss: {
    label: 'Chưa đạt',
    className:
      'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
  },
};

const WAKE_TIME_PRESETS = ['06:00', '06:30', '07:00'] as const;

const RECOVERY_CHECKLIST = [
  'Ngủ 7–8 tiếng để cơ hồi phục',
  'Giữ đủ đạm ~1.9g/kg cân nặng',
  'Uống đủ nước, giãn cơ 10–15 phút',
];

function createQuickEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `quick_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildCatchUpEntry(
  food: FoodItem,
  multiplier: number = 1,
): NutritionLogEntry {
  return {
    id: createQuickEntryId(),
    foodId: food.id,
    name: food.name,
    servingLabel: food.servingLabel,
    slot: 'snack',
    context: food.context,
    multiplier,
    calories: food.calories,
    proteinG: food.proteinG,
    carbsG: food.carbsG,
    fatG: food.fatG,
    loggedAt: new Date().toISOString(),
  };
}

function MacroProgressBar({
  label,
  current,
  target,
  unit,
  barClassName,
  dotClassName,
  valueTestId,
}: {
  label: string;
  current: number;
  target: number;
  unit: string;
  barClassName: string;
  dotClassName: string;
  valueTestId?: string;
}) {
  const safeTarget = Math.max(1, target);
  const percent = Math.min(100, Math.round((current / safeTarget) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
          <span
            className={`h-2 w-2 rounded-full ${dotClassName}`}
            aria-hidden={true}
          />
          {label}
        </span>
        <span
          data-testid={valueTestId}
          className="font-bold tabular-nums text-slate-900 dark:text-slate-100"
        >
          {current} / {target} {unit}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={target}
          aria-valuenow={current}
          className={`progress-shimmer h-full rounded-full transition-all duration-500 ease-out ${barClassName}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function CalorieRing({
  current,
  target,
  status,
}: {
  current: number;
  target: number;
  status: NutritionStatus;
}) {
  const safeTarget = Math.max(1, target);
  const rawPercent = Math.round((current / safeTarget) * 100);
  const clamped = Math.min(100, Math.max(0, rawPercent));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;
  const strokeClass =
    status === 'on_target'
      ? 'stroke-emerald-500'
      : status === 'over'
        ? 'stroke-amber-500'
        : 'stroke-orange-500';

  return (
    <div
      className="relative flex h-24 w-24 shrink-0 items-center justify-center"
      aria-hidden={true}
    >
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          strokeWidth="8"
          className="stroke-slate-200 dark:stroke-slate-800"
        />
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={`transition-all duration-700 ease-out ${strokeClass}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-2xl font-extrabold leading-none text-slate-900 dark:text-white">
          {rawPercent}%
        </span>
        <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Calo
        </span>
      </div>
    </div>
  );
}

/** Tab 1 ("Hôm nay") dashboard showing phase, workout, nutrition catch-up, water & sleep. */
export function TodayTab({
  onStartWorkout,
  onNavigateTab,
}: {
  onStartWorkout: (templateId: string) => void;
  onNavigateTab: (tab: TabId) => void;
}) {
  const { state, todayStr, macroTargets, actions } = useAppState();
  const [viewMode, setViewMode] = useState<'overview' | 'review'>('overview');
  const {
    schedule,
    profile,
    workoutHistory,
    nutritionLogsByDate,
    dailyHabitsByDate,
  } = state;

  const currentWeek = getEffectiveTrainingWeekNumber(
    profile.startDate,
    todayStr,
    schedule.pausedWeekMondays,
  );
  const clampedWeek = Math.min(52, currentWeek);
  const isCurrentWeekPaused = isWeekPaused(schedule, todayStr);
  const phaseDef = PHASE_DEFINITIONS[schedule.currentPhase];
  const streaks = computeStreaks(
    schedule,
    workoutHistory,
    nutritionLogsByDate,
    profile.startDate,
    todayStr,
  );
  const phasePrompt = getPhaseAdvancePrompt(
    schedule,
    profile.startDate,
    todayStr,
  );
  const resolvedWorkout = resolveWorkoutForDate(schedule, todayStr);
  const isDeloadSuggested =
    resolvedWorkout?.isDeloadSuggested ??
    shouldSuggestDeload(schedule, todayStr);
  const workoutTemplate = resolvedWorkout
    ? WORKOUT_TEMPLATES_BY_ID[resolvedWorkout.templateId]
    : undefined;
  const completedToday = resolvedWorkout
    ? workoutHistory.some(
        (record) =>
          record.date === todayStr &&
          record.templateId === resolvedWorkout.templateId,
      )
    : false;

  const todayEntries = nutritionLogsByDate[todayStr] ?? [];
  const totals = summarizeDailyNutrition(todayEntries);
  const evaluation = evaluateDailyNutrition(totals, macroTargets);
  const smartBoosters = recommendSmartBoosters(
    [...FOODS, ...state.customFoods],
    evaluation,
    { limit: 3 },
  );

  const habits = dailyHabitsByDate[todayStr] ?? { waterMl: 0, sleepHours: null };
  const waterTarget = Math.max(250, profile.waterTargetMl);
  const waterPercent = Math.min(
    100,
    Math.round((habits.waterMl / waterTarget) * 100),
  );
  const isLowSleep = habits.sleepHours !== null && habits.sleepHours < 6;

  const sleepSchedule = recommendSleepSchedule({
    wakeTime: profile.targetWakeTime,
    isWorkoutDay: Boolean(resolvedWorkout),
    workoutEndTime: resolvedWorkout?.slot.endTime ?? null,
    examWeekMode: schedule.examWeekMode,
  });

  const endOfDay = evaluateEndOfDay({
    nutritionEvaluation: evaluation,
    totals,
    targets: macroTargets,
    habits,
    waterTargetMl: waterTarget,
    isWorkoutDay: Boolean(resolvedWorkout),
    workoutCompleted: completedToday,
    sleepSchedule,
  });

  const reviewScoreAccent =
    endOfDay.grade === 'excellent'
      ? 'text-emerald-600 dark:text-emerald-400'
      : endOfDay.grade === 'good'
        ? 'text-amber-600 dark:text-amber-400'
        : endOfDay.grade === 'fair'
          ? 'text-orange-600 dark:text-orange-400'
          : 'text-rose-600 dark:text-rose-400';

  const heroImageSrc = resolvedWorkout
    ? './images/hero-workout.jpg'
    : './images/progress-banner.jpg';

  return (
    <div className="space-y-5">
      {/* Photographic Athletic Hero Banner & Bento KPI Strip */}
      <section className="card-hero animate-enter">
        <img
          src={heroImageSrc}
          alt={resolvedWorkout ? 'Không gian tập gym hiện đại' : 'Khung tạ nghỉ hồi phục'}
          className="hero-kenburns absolute inset-0 h-full w-full object-cover object-center opacity-85"
        />
        <div
          className={`absolute inset-0 ${
            resolvedWorkout
              ? 'hero-scrim'
              : 'bg-gradient-to-br from-slate-950/95 via-[#030391]/70 to-slate-950/80'
          }`}
          aria-hidden={true}
        />
        <div className="relative p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="glass-pill border-orange-400/40 bg-orange-500/20 text-orange-200">
                  Giai đoạn {schedule.currentPhase}
                </span>
                <span className="glass-pill">Tuần {clampedWeek}/52</span>
                <span className="glass-pill border-[#38BDF8]/40 bg-[#1488DB]/25 text-sky-100">
                  <BkCrestIcon className="h-3.5 w-3.5" />
                  BK TP.HCM
                </span>
                {isCurrentWeekPaused && (
                  <span className="glass-pill border-[#38BDF8]/50 bg-[#1488DB]/30 text-sky-100">
                    Tuần tạm hoãn
                  </span>
                )}
                {schedule.examWeekMode && (
                  <span className="glass-pill border-amber-400/45 bg-amber-500/25 text-amber-100">
                    Tuần thi
                  </span>
                )}
                {isDeloadSuggested && (
                  <span className="glass-pill border-amber-400/45 bg-amber-500/25 text-amber-100">
                    Deload
                  </span>
                )}
              </div>
              <h1 className="font-display mt-3 text-4xl font-extrabold uppercase leading-none tracking-tight text-white sm:text-5xl">
                Hôm nay
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm font-medium text-slate-200/90">
                {phaseDef.title} • {phaseDef.repRestNote}
              </p>
            </div>

            <div
              role="group"
              aria-label="Chế độ xem trong ngày"
              className="flex w-full gap-1.5 rounded-xl border border-white/15 bg-slate-950/65 backdrop-blur-md p-1 sm:w-auto sm:min-w-[316px]"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'overview'}
                onClick={() => setViewMode('overview')}
                className={`min-h-[44px] shrink-0 whitespace-nowrap cursor-pointer rounded-lg px-3 py-2 text-[11px] sm:text-xs font-bold transition-all duration-150 ${
                  viewMode === 'overview'
                    ? 'bg-orange-500 text-slate-950 shadow-sm'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                Tổng quan
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'review'}
                onClick={() => setViewMode('review')}
                className={`inline-flex min-h-[44px] flex-1 min-w-0 cursor-pointer items-center justify-center gap-1 sm:gap-1.5 rounded-lg px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold transition-all duration-150 ${
                  viewMode === 'review'
                    ? 'bg-orange-500 text-slate-950 shadow-sm'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                {habits.dayReviewDone ? (
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 ${
                      viewMode === 'review'
                        ? 'text-slate-950'
                        : 'text-emerald-400'
                    }`}
                    aria-hidden={true}
                  />
                ) : (
                  <ClipboardCheck
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden={true}
                  />
                )}
                <span className="truncate whitespace-nowrap">
                  Đánh giá cuối ngày
                </span>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                    viewMode === 'review'
                      ? 'bg-slate-950/20 text-slate-950'
                      : 'bg-white/15 text-white'
                  }`}
                >
                  {endOfDay.score}
                </span>
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3.5">
            <div className="rounded-2xl border border-white/15 bg-slate-950/55 backdrop-blur-md p-3 sm:p-4">
              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                Buổi tuần
              </p>
              <p className="font-display mt-1 text-2xl font-extrabold leading-none text-white sm:text-3xl">
                {streaks.completedThisWeek}/{streaks.targetThisWeek}
              </p>
              <div className="mt-2 flex items-center gap-1" aria-hidden={true}>
                {Array.from({ length: Math.max(1, streaks.targetThisWeek) }).map(
                  (_, idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 flex-1 rounded-full transition-colors ${
                        idx < streaks.completedThisWeek
                          ? 'bg-emerald-400'
                          : 'bg-white/20'
                      }`}
                    />
                  ),
                )}
              </div>
            </div>
            <div className="rounded-2xl border border-orange-400/30 bg-slate-950/55 backdrop-blur-md p-3 sm:p-4">
              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide text-orange-200/90">
                Chuỗi tuần
              </p>
              <p className="font-display mt-1 flex items-center gap-1 whitespace-nowrap text-xl font-extrabold leading-none text-orange-400 sm:gap-1.5 sm:text-3xl">
                <Flame
                  className="animate-flame h-4 w-4 shrink-0 sm:h-5 sm:w-5"
                  aria-hidden={true}
                />
                <span>{streaks.weeklyStreak} tuần</span>
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-400/30 bg-slate-950/55 backdrop-blur-md p-3 sm:p-4">
              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide text-emerald-200/90">
                Check-in
              </p>
              <p className="font-display mt-1 whitespace-nowrap text-xl font-extrabold leading-none text-emerald-400 sm:text-3xl">
                {streaks.dailyCheckInStreak} ngày
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Focused End-of-Day Review View */}
      {viewMode === 'review' ? (
        <section
          key="review"
          data-testid="end-of-day-review"
          className="card-surface animate-enter p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/35 bg-violet-500/15 px-3 py-1 text-xs font-bold text-violet-700 dark:text-violet-300">
                  <ClipboardCheck className="h-3.5 w-3.5" aria-hidden={true} />
                  Tổng kết hôm nay
                </span>
                <span className="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                  {endOfDay.passedCount}/{endOfDay.totalPillars} tiêu chí đạt
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {endOfDay.headline}
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <div className="card-muted px-4 py-2 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Điểm ngày
                </p>
                <p
                  data-testid="end-of-day-score"
                  className={`font-display text-3xl font-extrabold leading-none tabular-nums ${reviewScoreAccent}`}
                >
                  {endOfDay.score}/100
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('overview')}
                className="min-h-[44px] cursor-pointer rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Quay lại tổng quan
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {endOfDay.pillars.map((pillar) => {
              const badge = PILLAR_STATUS_BADGE[pillar.status];
              return (
                <div
                  key={pillar.id}
                  data-testid={`review-pillar-${pillar.id}`}
                  className="card-muted flex flex-col justify-between gap-3 p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {pillar.title}
                      </h3>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
                          {pillar.score}/{pillar.maxScore}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      {pillar.summary}
                    </p>
                    {pillar.actionTip && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {pillar.actionTip}
                      </p>
                    )}
                  </div>

                  {pillar.id === 'nutrition' && pillar.status !== 'pass' && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('nutrition')}
                      className="min-h-[44px] w-full cursor-pointer rounded-xl border border-orange-500/40 bg-orange-500/10 px-3 py-2 text-xs font-bold text-orange-700 dark:text-orange-300 hover:bg-orange-500/20 transition-colors"
                    >
                      Bù nhanh ở tab Ăn uống
                    </button>
                  )}

                  {pillar.id === 'sleep' && (
                    <div className="space-y-2 border-t border-slate-200/80 dark:border-slate-800 pt-2.5">
                      <p className="text-[11px] font-semibold text-violet-700 dark:text-violet-300 tabular-nums">
                        Lên giường {sleepSchedule.idealBedtime} • Dậy{' '}
                        {sleepSchedule.wakeTime}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[6, 7, 8].map((hrs) => (
                          <button
                            key={hrs}
                            type="button"
                            onClick={() => actions.setSleepHours(todayStr, hrs)}
                            className={`min-h-[44px] min-w-[44px] cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                              habits.sleepHours === hrs
                                ? 'border-violet-500 bg-violet-500/20 text-violet-700 dark:text-violet-300'
                                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {hrs}h
                          </button>
                        ))}
                        <label className="ml-auto flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          <span className="sr-only">
                            Giờ dự kiến ngủ tối nay
                          </span>
                          <input
                            type="time"
                            aria-label="Giờ dự kiến ngủ tối nay"
                            value={habits.bedtimeLogged ?? ''}
                            onChange={(event) => {
                              const val = event.target.value;
                              if (val === '') {
                                actions.setBedtimeLogged(todayStr, null);
                              } else if (isValidTimeHhMm(val)) {
                                actions.setBedtimeLogged(todayStr, val);
                              }
                            }}
                            className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {pillar.id === 'hydration' && pillar.status !== 'pass' && (
                    <button
                      type="button"
                      onClick={() => actions.adjustWater(todayStr, 250)}
                      className="min-h-[44px] w-full cursor-pointer rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 transition-colors"
                    >
                      +250 ml nước ngay
                    </button>
                  )}

                  {pillar.id === 'workout' &&
                    Boolean(resolvedWorkout) &&
                    !completedToday && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('schedule')}
                        className="min-h-[44px] w-full cursor-pointer rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        Xem lịch tập
                      </button>
                    )}
                </div>
              );
            })}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                Làm tốt hôm nay
              </h3>
              {endOfDay.highlights.length > 0 ? (
                <ul className="space-y-1.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                  {endOfDay.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden={true}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  Hãy bắt đầu ghi 1–2 mục nhỏ (nước, giấc ngủ hoặc bữa ăn) để
                  hoàn thiện ngày hôm nay.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                Cần bù tối nay / Lưu ý ngày mai
              </h3>
              {endOfDay.actionItems.length > 0 ? (
                <ul className="space-y-1.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                  {endOfDay.actionItems.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <ArrowRight
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                        aria-hidden={true}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  Tuyệt vời! Bạn đã đạt cả 4 tiêu chí — cứ giữ giờ đi ngủ{' '}
                  {sleepSchedule.idealBedtime} để ngày mai tiếp tục sung sức.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {habits.bedtimeLogged
                ? `Đã ghi giờ ngủ dự kiến tối nay: ${habits.bedtimeLogged}`
                : `Gợi ý tối nay: thư giãn ${sleepSchedule.windDownTime} • lên giường ${sleepSchedule.idealBedtime}`}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('progress')}
                className="min-h-[46px] cursor-pointer rounded-xl border border-[#1488DB]/40 bg-[#1488DB]/10 px-4 py-2 text-xs font-bold text-[#030391] dark:text-[#38BDF8] hover:bg-[#1488DB]/20 transition-colors"
              >
                Xem đánh giá tuần
              </button>
              <button
                type="button"
                onClick={() =>
                  actions.setDayReviewDone(todayStr, !habits.dayReviewDone)
                }
                className={`min-h-[46px] rounded-xl px-5 py-2.5 text-sm ${
                  habits.dayReviewDone ? 'btn-success' : 'btn-energy'
                }`}
              >
                {habits.dayReviewDone
                  ? 'Đã chốt đánh giá hôm nay ✓'
                  : 'Xác nhận hoàn tất đánh giá hôm nay'}
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
      {/* Phase Advance Banner */}
      {phasePrompt && (
        <section
          aria-label="Gợi ý chuyển giai đoạn"
          className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 sm:p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-700 dark:text-emerald-400">
                <Sparkles className="h-5 w-5" aria-hidden={true} />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Đã đến lúc chuyển sang {phasePrompt.label}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Bạn đã bước vào tuần {phasePrompt.currentWeek}. Nâng giai đoạn
                  để cập nhật mục tiêu và lịch tập phù hợp hơn.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  actions.setPhase(phasePrompt.suggestedPhase, true)
                }
                className="btn-success min-h-[44px] rounded-xl px-4 py-2 text-sm"
              >
                Chuyển ngay
              </button>
              <button
                type="button"
                onClick={() =>
                  actions.dismissPhasePrompt(phasePrompt.suggestedPhase)
                }
                className="min-h-[44px] cursor-pointer rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Để sau
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Today's Workout or Rest Day Card */}
      <section
        className={`card-surface animate-enter stagger-1 border-l-4 p-5 sm:p-6 ${
          isCurrentWeekPaused
            ? 'border-l-[#1488DB]'
            : resolvedWorkout && workoutTemplate
              ? completedToday
                ? 'border-l-emerald-500'
                : 'border-l-orange-500'
              : 'border-l-emerald-500'
        }`}
      >
        {isCurrentWeekPaused ? (
          <div
            data-testid="paused-week-card"
            className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1488DB]/15 text-[#030391] dark:text-[#38BDF8]">
                <PauseCircle className="h-6 w-6" aria-hidden={true} />
              </div>
              <div>
                <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  Tuần đang tạm hoãn
                </h2>
                <p className="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  Không tính vào tiến độ 52 tuần • Giữ nguyên chuỗi tuần
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => actions.togglePausedWeek(todayStr)}
              className="btn-energy min-h-[44px] shrink-0 rounded-xl px-4 py-2 text-xs"
            >
              Hủy tạm hoãn tuần này
            </button>
          </div>
        ) : resolvedWorkout && workoutTemplate ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span
                    className={`inline-flex items-center gap-1.5 ${
                      completedToday
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-orange-600 dark:text-orange-400'
                    }`}
                  >
                    <Dumbbell className="h-4 w-4" aria-hidden={true} />
                    Buổi tập hôm nay
                  </span>
                  <span aria-hidden={true}>•</span>
                  <span className="tabular-nums">
                    {resolvedWorkout.slot.startTime} –{' '}
                    {resolvedWorkout.slot.endTime}
                  </span>
                  <span aria-hidden={true}>•</span>
                  <span>~{workoutTemplate.estimatedMinutes} phút</span>
                </div>
                <h2 className="font-display mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                  {workoutTemplate.title}
                </h2>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                  {workoutTemplate.focus}
                </p>
              </div>

              {completedToday && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" aria-hidden={true} />
                  Đã hoàn thành hôm nay
                </span>
              )}
            </div>

            {resolvedWorkout.isDeloadSuggested && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-300">
                Gợi ý tuần Deload: Giảm 20–30% mức tạ và giữ 2–3 rep dự trữ để
                khớp và hệ thần kinh hồi phục.
              </div>
            )}

            <ul className="grid gap-2 sm:grid-cols-2">
              {workoutTemplate.exercises.slice(0, 4).map((target) => {
                const ex = EXERCISES_BY_ID[target.exerciseId];
                return (
                  <li
                    key={target.exerciseId}
                    className="card-muted flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {ex ? `${ex.nameVi} (${ex.nameEn})` : target.exerciseId}
                    </span>
                    <span className="shrink-0 rounded-md bg-slate-200/70 dark:bg-slate-800 px-2 py-0.5 font-bold tabular-nums text-slate-700 dark:text-slate-300">
                      {target.sets} × {target.reps}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Tổng {workoutTemplate.exercises.length} bài tập trong giáo án
              </span>
              <button
                type="button"
                onClick={() => onStartWorkout(resolvedWorkout.templateId)}
                className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm ${
                  completedToday ? 'btn-success' : 'btn-energy btn-energy-glow'
                }`}
              >
                <Play className="h-4 w-4 fill-current" aria-hidden={true} />
                <span>Bắt đầu tập</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Lịch hôm nay
                </p>
                <h2 className="font-display mt-0.5 text-2xl font-extrabold text-slate-900 dark:text-white">
                  Ngày nghỉ hồi phục
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('schedule')}
                className="min-h-[44px] cursor-pointer rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-orange-500/40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Xem lịch tập
              </button>
            </div>
            <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
              {RECOVERY_CHECKLIST.map((tip) => (
                <li
                  key={tip}
                  className="card-muted flex items-start gap-2.5 px-3.5 py-2.5"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
                    aria-hidden={true}
                  />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Nutrition Evaluation & Quick Catch-up */}
      <section className="card-surface animate-enter stagger-2 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Utensils className="h-4.5 w-4.5" aria-hidden={true} />
            </div>
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Dinh dưỡng hôm nay
            </h2>
          </div>
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${STATUS_BADGE_CLASSES[evaluation.status]}`}
          >
            {evaluation.label}
          </span>
        </div>

        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <CalorieRing
            current={totals.calories}
            target={macroTargets.calories}
            status={evaluation.status}
          />
          <div className="grid flex-1 gap-3.5 sm:grid-cols-2">
            <MacroProgressBar
              label="Calo"
              current={totals.calories}
              target={macroTargets.calories}
              unit="kcal"
              dotClassName={
                evaluation.status === 'on_target'
                  ? 'bg-emerald-500'
                  : 'bg-orange-500'
              }
              barClassName={
                evaluation.status === 'on_target'
                  ? 'bg-emerald-500'
                  : evaluation.status === 'over'
                    ? 'bg-amber-500'
                    : 'bg-orange-500'
              }
              valueTestId="consumed-calories"
            />
            <MacroProgressBar
              label="Đạm (Protein)"
              current={totals.proteinG}
              target={macroTargets.proteinG}
              unit="g"
              dotClassName={
                evaluation.proteinRatio >= 0.9
                  ? 'bg-emerald-500'
                  : 'bg-amber-500'
              }
              barClassName={
                evaluation.proteinRatio >= 0.9
                  ? 'bg-emerald-500'
                  : 'bg-amber-500'
              }
              valueTestId="consumed-protein"
            />
            <MacroProgressBar
              label="Tinh bột (Carbs)"
              current={totals.carbsG}
              target={macroTargets.carbsG}
              unit="g"
              dotClassName="bg-sky-500"
              barClassName="bg-sky-500"
            />
            <MacroProgressBar
              label="Chất béo (Fat)"
              current={totals.fatG}
              target={macroTargets.fatG}
              unit="g"
              dotClassName="bg-violet-500"
              barClassName="bg-violet-500"
            />
          </div>
        </div>

        {(evaluation.status === 'under' ||
          evaluation.status === 'low_protein_high_cal') && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-300">
            {evaluation.deficit.calories > 0
              ? `Còn thiếu khoảng ${evaluation.deficit.calories} kcal và ${evaluation.deficit.proteinG}g đạm so với mục tiêu hôm nay.`
              : `Còn thiếu khoảng ${evaluation.deficit.proteinG}g đạm so với mục tiêu hôm nay.`}
          </div>
        )}

        {evaluation.status === 'over' && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-300">
            Đã vượt khoảng {evaluation.surplusCalories} kcal so với mục tiêu hôm
            nay.
          </div>
        )}

        {smartBoosters.length > 0 && (
          <div className="space-y-2.5 border-t border-slate-200/80 dark:border-slate-800/80 pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Bù nhanh (1 chạm)
              </p>
              <span className="rounded-full bg-[#1488DB]/12 px-2 py-0.5 text-[10px] font-bold text-[#030391] dark:text-[#38BDF8]">
                Sinh tố &amp; món phụ
              </span>
            </div>
            <div
              data-testid="quick-catchup-section"
              className="grid gap-2.5 sm:grid-cols-3"
            >
              {smartBoosters.map((rec) => {
                const visual = getFoodVisual(rec.food);
                const Icon = visual.Icon;
                return (
                  <button
                    key={rec.food.id}
                    type="button"
                    onClick={() =>
                      actions.addNutritionEntry(
                        todayStr,
                        buildCatchUpEntry(rec.food, rec.recommendedMultiplier),
                      )
                    }
                    className="card-muted card-interactive group flex min-h-[64px] cursor-pointer items-center gap-3 p-3 text-left hover:border-orange-500/50 hover:bg-orange-500/5"
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${visual.boxClassName}`}
                      aria-hidden={true}
                    >
                      <Icon className="h-4.5 w-4.5" aria-hidden={true} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                        <span className="truncate">{rec.food.name}</span>
                      </span>
                      <span className="mt-0.5 block text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                        +{rec.boostCalories} kcal •{' '}
                        <span className="text-emerald-700 dark:text-emerald-400">
                          +{rec.boostProteinG}g P
                        </span>
                      </span>
                    </span>
                    <Plus
                      className="h-4 w-4 shrink-0 text-orange-500 transition-transform duration-150 group-hover:scale-110"
                      aria-hidden={true}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onNavigateTab('nutrition')}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-orange-600 dark:text-orange-400 hover:bg-orange-500/10 transition-colors"
          >
            <span>Mở nhật ký ăn uống</span>
            <ArrowRight className="h-4 w-4" aria-hidden={true} />
          </button>
        </div>
      </section>

      {/* Water & Sleep Recovery Bento */}
      <section className="animate-enter stagger-3 grid gap-4 md:grid-cols-2">
        {/* Water Card */}
        <div className="card-surface p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
                <Droplets className="h-4.5 w-4.5" aria-hidden={true} />
              </div>
              <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
                Nước uống
              </h2>
            </div>
            <span
              key={habits.waterMl}
              data-testid="water-display"
              className="animate-pop text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100"
            >
              {habits.waterMl} / {waterTarget} ml
            </span>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
            <div
              role="progressbar"
              aria-label="Nước uống"
              aria-valuemin={0}
              aria-valuemax={waterTarget}
              aria-valuenow={habits.waterMl}
              className={`progress-shimmer h-full rounded-full transition-all duration-500 ease-out ${
                habits.waterMl >= waterTarget
                  ? 'bg-emerald-500'
                  : 'bg-sky-500'
              }`}
              style={{ width: `${waterPercent}%` }}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={habits.waterMl <= 0}
              onClick={() => actions.adjustWater(todayStr, -250)}
              className="min-h-[44px] cursor-pointer rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              -250 ml
            </button>
            <button
              type="button"
              onClick={() => actions.adjustWater(todayStr, 250)}
              className="min-h-[44px] flex-1 cursor-pointer rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 transition-colors shadow-sm shadow-sky-500/25"
            >
              +250 ml
            </button>
            <button
              type="button"
              onClick={() => actions.adjustWater(todayStr, 500)}
              className="min-h-[44px] flex-1 cursor-pointer rounded-xl border border-sky-500/35 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 transition-colors"
            >
              +500 ml
            </button>
          </div>
        </div>

        {/* Sleep Card */}
        <div className="card-surface p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
                <Moon className="h-4.5 w-4.5" aria-hidden={true} />
              </div>
              <label
                htmlFor="today-sleep-hours"
                className="font-display text-xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white"
              >
                Giờ ngủ đêm qua
              </label>
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Khuyến nghị 7–8 giờ
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="today-sleep-hours"
              type="number"
              min={0}
              max={24}
              step={0.5}
              placeholder="Ví dụ: 7.5"
              value={habits.sleepHours ?? ''}
              onChange={(event) => {
                const raw = event.target.value;
                if (raw === '') {
                  actions.setSleepHours(todayStr, null);
                  return;
                }
                const parsed = Number(raw);
                if (!Number.isNaN(parsed)) {
                  actions.setSleepHours(todayStr, parsed);
                }
              }}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-orange-500 focus:outline-none"
            />
            {[6, 7, 8].map((hrs) => (
              <button
                key={hrs}
                type="button"
                onClick={() => actions.setSleepHours(todayStr, hrs)}
                className={`min-h-[44px] min-w-[44px] shrink-0 cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                  habits.sleepHours === hrs
                    ? 'border-violet-500 bg-violet-500/20 text-violet-700 dark:text-violet-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {hrs}h
              </button>
            ))}
          </div>

          {isLowSleep && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-300">
              Bạn ngủ dưới 6 giờ: Hôm nay hãy giảm nhẹ mức tạ hoặc bớt 1 hiệp ở
              bài nặng để tránh quá tải và hồi phục tốt hơn.
            </div>
          )}

          {/* Recommended Bedtime Schedule */}
          <div
            data-testid="sleep-recommendation"
            className="space-y-3 border-t border-slate-200/80 dark:border-slate-800 pt-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                <AlarmClock
                  className="h-4 w-4 text-violet-500"
                  aria-hidden={true}
                />
                Đề xuất giờ ngủ tối nay
              </span>
              <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-bold text-violet-700 dark:text-violet-300">
                Mục tiêu {sleepSchedule.targetSleepHours} giờ
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="card-muted p-2.5 text-center">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Nên lên giường
                </p>
                <p
                  data-testid="recommended-bedtime"
                  className="font-display mt-0.5 text-2xl font-extrabold leading-none tabular-nums text-violet-600 dark:text-violet-400"
                >
                  {sleepSchedule.idealBedtime}
                </p>
              </div>
              <div className="card-muted p-2.5 text-center">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Muộn nhất
                </p>
                <p
                  data-testid="latest-bedtime"
                  className="font-display mt-0.5 text-2xl font-extrabold leading-none tabular-nums text-slate-900 dark:text-white"
                >
                  {sleepSchedule.latestBedtime}
                </p>
              </div>
            </div>

            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              Thư giãn từ {sleepSchedule.windDownTime} • Ngừng caffeine sau{' '}
              {sleepSchedule.caffeineCutoff}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="target-wake-time"
                className="text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Giờ thức dậy mục tiêu
              </label>
              <input
                id="target-wake-time"
                type="time"
                value={sleepSchedule.wakeTime}
                onChange={(event) => {
                  const val = event.target.value;
                  if (isValidTimeHhMm(val)) {
                    actions.updateProfile({ targetWakeTime: val });
                  }
                }}
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-bold tabular-nums text-slate-900 dark:text-white"
              />
              <div className="flex flex-wrap gap-1.5">
                {WAKE_TIME_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      actions.updateProfile({ targetWakeTime: preset })
                    }
                    className={`min-h-[44px] cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-bold tabular-nums transition-colors ${
                      sleepSchedule.wakeTime === preset
                        ? 'border-violet-500 bg-violet-500/20 text-violet-700 dark:text-violet-300'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">
              {sleepSchedule.advice}
            </p>

            {sleepSchedule.lateWorkoutNote && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-900 dark:text-amber-300">
                {sleepSchedule.lateWorkoutNote}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* End-of-Day Review Summary Card */}
      <section
        data-testid="end-of-day-summary-card"
        className="card-surface animate-enter stagger-4 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
              <ClipboardCheck className="h-5 w-5" aria-hidden={true} />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
                Đánh giá cuối ngày
              </h2>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {endOfDay.headline} • {endOfDay.passedCount}/
                {endOfDay.totalPillars} tiêu chí đạt
              </p>
            </div>
          </div>

          <span
            className={`font-display text-3xl font-extrabold tabular-nums ${reviewScoreAccent}`}
          >
            {endOfDay.score}/100
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {endOfDay.pillars.map((pillar) => {
            const badge = PILLAR_STATUS_BADGE[pillar.status];
            return (
              <span
                key={pillar.id}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${badge.className}`}
              >
                <span>{pillar.title}:</span>
                <span className="font-bold">{badge.label}</span>
              </span>
            );
          })}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('progress')}
            className="min-h-[44px] cursor-pointer rounded-xl border border-[#1488DB]/40 bg-[#1488DB]/10 px-4 py-2 text-xs font-bold text-[#030391] dark:text-[#38BDF8] hover:bg-[#1488DB]/20 transition-colors"
          >
            Xem đánh giá tuần
          </button>
          <button
            type="button"
            onClick={() => setViewMode('review')}
            className="btn-energy inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs"
          >
            <span>Mở đánh giá cuối ngày</span>
            <ArrowRight className="h-4 w-4" aria-hidden={true} />
          </button>
        </div>
      </section>
        </>
      )}
    </div>
  );
}
