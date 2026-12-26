import {
  CheckCircle2,
  Droplets,
  Dumbbell,
  Flame,
  Moon,
  Play,
  Plus,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import {
  EXERCISES_BY_ID,
  PHASE_DEFINITIONS,
  WORKOUT_TEMPLATES_BY_ID,
} from '../data/exercises';
import { FOODS } from '../data/foods';
import { getCurrentWeekNumber } from '../lib/dateUtils';
import {
  evaluateDailyNutrition,
  recommendCatchUpFoods,
  summarizeDailyNutrition,
} from '../lib/nutritionCalculator';
import {
  computeStreaks,
  getPhaseAdvancePrompt,
  resolveWorkoutForDate,
  shouldSuggestDeload,
} from '../lib/scheduleEngine';
import type { FoodItem, NutritionLogEntry, NutritionStatus } from '../types/domain';
import type { TabId } from './Layout';

const STATUS_BADGE_CLASSES: Record<NutritionStatus, string> = {
  under:
    'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  low_protein_high_cal:
    'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  on_target:
    'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  over: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
};

const RECOVERY_CHECKLIST = [
  'Ngủ đủ 7–8 tiếng để cơ bắp tái tạo và phục hồi hệ thần kinh.',
  'Ăn đủ lượng đạm mục tiêu (khoảng 1.9g/kg cân nặng) dù là ngày nghỉ.',
  'Uống đủ nước và đi bộ nhẹ hoặc giãn cơ 10–15 phút cho đỡ mỏi.',
];

function createQuickEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `quick_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildCatchUpEntry(food: FoodItem): NutritionLogEntry {
  return {
    id: createQuickEntryId(),
    foodId: food.id,
    name: food.name,
    servingLabel: food.servingLabel,
    slot: 'snack',
    context: food.context,
    multiplier: 1,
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
  valueTestId,
}: {
  label: string;
  current: number;
  target: number;
  unit: string;
  barClassName: string;
  valueTestId?: string;
}) {
  const safeTarget = Math.max(1, target);
  const percent = Math.min(100, Math.round((current / safeTarget) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-600 dark:text-slate-300">
          {label}
        </span>
        <span
          data-testid={valueTestId}
          className="font-semibold tabular-nums text-slate-900 dark:text-slate-100"
        >
          {current} / {target} {unit}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={target}
          aria-valuenow={current}
          className={`h-full rounded-full transition-all ${barClassName}`}
          style={{ width: `${percent}%` }}
        />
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
  const { schedule, profile, workoutHistory, nutritionLogsByDate, dailyHabitsByDate } =
    state;

  const currentWeek = getCurrentWeekNumber(profile.startDate, todayStr);
  const clampedWeek = Math.min(52, currentWeek);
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
  const catchUpFoods = recommendCatchUpFoods(
    [...FOODS, ...state.customFoods],
    evaluation,
    3,
  );

  const habits = dailyHabitsByDate[todayStr] ?? { waterMl: 0, sleepHours: null };
  const waterTarget = Math.max(250, profile.waterTargetMl);
  const waterPercent = Math.min(
    100,
    Math.round((habits.waterMl / waterTarget) * 100),
  );
  const isLowSleep = habits.sleepHours !== null && habits.sleepHours < 6;

  return (
    <div className="space-y-5">
      {/* Header & Streak Summary */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Giai đoạn {schedule.currentPhase}
              </span>
              <span className="inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                Tuần {clampedWeek}/52
              </span>
              {schedule.examWeekMode && (
                <span className="inline-flex items-center rounded-full bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                  Chế độ Tuần thi
                </span>
              )}
              {isDeloadSuggested && (
                <span className="inline-flex items-center rounded-full bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                  Tuần gợi ý Deload
                </span>
              )}
            </div>
            <h1 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Hôm nay
            </h1>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              {phaseDef.title} • {phaseDef.repRestNote}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 p-3 border border-slate-200/70 dark:border-slate-800/80">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Buổi tuần này
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {streaks.completedThisWeek}/{streaks.targetThisWeek}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 p-3 border border-slate-200/70 dark:border-slate-800/80">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Chuỗi tuần đạt
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              <Flame className="h-4 w-4 shrink-0" />
              <span>{streaks.weeklyStreak} tuần</span>
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 p-3 border border-slate-200/70 dark:border-slate-800/80">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Chuỗi check-in
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {streaks.dailyCheckInStreak} ngày
            </p>
          </div>
        </div>
      </section>

      {/* Phase Advance Banner */}
      {phasePrompt && (
        <section
          aria-label="Gợi ý chuyển giai đoạn"
          className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 dark:bg-emerald-500/10"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Đã đến lúc chuyển sang {phasePrompt.label}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Bạn đã bước vào tuần {phasePrompt.currentWeek}. Nâng giai đoạn để
                  cập nhật mục tiêu và lịch tập phù hợp hơn.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => actions.setPhase(phasePrompt.suggestedPhase, true)}
                className="min-h-[44px] rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors"
              >
                Chuyển ngay
              </button>
              <button
                type="button"
                onClick={() =>
                  actions.dismissPhasePrompt(phasePrompt.suggestedPhase)
                }
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Để sau
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Today's Workout or Rest Day Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
        {resolvedWorkout && workoutTemplate ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <Dumbbell className="h-4 w-4" />
                    Buổi tập hôm nay
                  </span>
                  <span>•</span>
                  <span>
                    {resolvedWorkout.slot.startTime} –{' '}
                    {resolvedWorkout.slot.endTime}
                  </span>
                  <span>•</span>
                  <span>~{workoutTemplate.estimatedMinutes} phút</span>
                </div>
                <h2 className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                  {workoutTemplate.title}
                </h2>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                  {workoutTemplate.focus}
                </p>
              </div>

              {completedToday && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  Đã hoàn thành hôm nay
                </span>
              )}
            </div>

            {resolvedWorkout.isDeloadSuggested && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                Gợi ý tuần Deload: Giảm 20–30% mức tạ và giữ 2–3 rep dự trữ để
                khớp và hệ thần kinh hồi phục.
              </div>
            )}

            <ul className="grid gap-1.5 sm:grid-cols-2">
              {workoutTemplate.exercises.slice(0, 4).map((target) => {
                const ex = EXERCISES_BY_ID[target.exerciseId];
                return (
                  <li
                    key={target.exerciseId}
                    className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-950/70 px-3 py-2 text-xs border border-slate-200/70 dark:border-slate-800/80"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200 pr-2">
                      {ex ? `${ex.nameVi} (${ex.nameEn})` : target.exerciseId}
                    </span>
                    <span className="shrink-0 text-slate-500 dark:text-slate-400 tabular-nums">
                      {target.sets} × {target.reps}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Tổng {workoutTemplate.exercises.length} bài tập trong giáo án
              </span>
              <button
                type="button"
                onClick={() => onStartWorkout(resolvedWorkout.templateId)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors"
              >
                <Play className="h-4 w-4" />
                <span>Bắt đầu tập</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  Lịch hôm nay
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                  Ngày nghỉ hồi phục
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('schedule')}
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Xem lịch tập
              </button>
            </div>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
              {RECOVERY_CHECKLIST.map((tip) => (
                <li key={tip} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Nutrition Evaluation & Quick Catch-up */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Utensils className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Dinh dưỡng hôm nay
            </h2>
          </div>
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${STATUS_BADGE_CLASSES[evaluation.status]}`}
          >
            {evaluation.label}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <MacroProgressBar
            label="Calo"
            current={totals.calories}
            target={macroTargets.calories}
            unit="kcal"
            barClassName={
              evaluation.status === 'on_target'
                ? 'bg-emerald-500'
                : 'bg-amber-500'
            }
            valueTestId="consumed-calories"
          />
          <MacroProgressBar
            label="Đạm (Protein)"
            current={totals.proteinG}
            target={macroTargets.proteinG}
            unit="g"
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
            barClassName="bg-sky-500"
          />
          <MacroProgressBar
            label="Chất béo (Fat)"
            current={totals.fatG}
            target={macroTargets.fatG}
            unit="g"
            barClassName="bg-violet-500"
          />
        </div>

        {(evaluation.status === 'under' ||
          evaluation.status === 'low_protein_high_cal') && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            {evaluation.deficit.calories > 0
              ? `Còn thiếu khoảng ${evaluation.deficit.calories} kcal và ${evaluation.deficit.proteinG}g đạm so với mục tiêu hôm nay.`
              : `Còn thiếu khoảng ${evaluation.deficit.proteinG}g đạm so với mục tiêu hôm nay.`}
          </p>
        )}

        {evaluation.status === 'over' && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Đã vượt khoảng {evaluation.surplusCalories} kcal so với mục tiêu hôm
            nay.
          </p>
        )}

        {catchUpFoods.length > 0 && (
          <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Bù nhanh ngoài nhà / tiện lợi (1 chạm):
            </p>
            <div
              data-testid="quick-catchup-section"
              className="grid gap-2 sm:grid-cols-3"
            >
              {catchUpFoods.map((food) => (
                <button
                  key={food.id}
                  type="button"
                  onClick={() =>
                    actions.addNutritionEntry(todayStr, buildCatchUpEntry(food))
                  }
                  className="flex min-h-[44px] flex-col items-start justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/70 px-3 py-2 text-left hover:border-emerald-500/50 hover:bg-emerald-500/5 transition-colors"
                >
                  <span className="flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <Plus className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span>{food.name}</span>
                  </span>
                  <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {food.calories} kcal • {food.proteinG}g đạm
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onNavigateTab('nutrition')}
            className="min-h-[44px] rounded-xl px-3 py-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors"
          >
            Mở nhật ký ăn uống →
          </button>
        </div>
      </section>

      {/* Water & Sleep Controls */}
      <section className="grid gap-4 md:grid-cols-2">
        {/* Water Card */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Droplets className="h-5 w-5 text-sky-500" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Nước uống
              </h2>
            </div>
            <span
              data-testid="water-display"
              className="text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200"
            >
              {habits.waterMl} / {waterTarget} ml
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              role="progressbar"
              aria-label="Nước uống"
              aria-valuemin={0}
              aria-valuemax={waterTarget}
              aria-valuenow={habits.waterMl}
              className={`h-full rounded-full transition-all ${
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
              className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
            >
              -250 ml
            </button>
            <button
              type="button"
              onClick={() => actions.adjustWater(todayStr, 250)}
              className="min-h-[44px] flex-1 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500 transition-colors"
            >
              +250 ml
            </button>
            <button
              type="button"
              onClick={() => actions.adjustWater(todayStr, 500)}
              className="min-h-[44px] flex-1 rounded-xl bg-sky-600/15 px-3.5 py-2 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-600/25 transition-colors"
            >
              +500 ml
            </button>
          </div>
        </div>

        {/* Sleep Card */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Moon className="h-5 w-5 text-indigo-400" />
              <label
                htmlFor="today-sleep-hours"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Giờ ngủ đêm qua
              </label>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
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
              className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
            />
            {[6, 7, 8].map((hrs) => (
              <button
                key={hrs}
                type="button"
                onClick={() => actions.setSleepHours(todayStr, hrs)}
                className={`min-h-[44px] min-w-[44px] shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  habits.sleepHours === hrs
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {hrs}h
              </button>
            ))}
          </div>

          {isLowSleep && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
              Bạn ngủ dưới 6 giờ: Hôm nay hãy giảm nhẹ mức tạ hoặc bớt 1 hiệp ở
              bài nặng để tránh quá tải và hồi phục tốt hơn.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
