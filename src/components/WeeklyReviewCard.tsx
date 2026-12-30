import {
  AlertCircle,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Dumbbell,
  Moon,
  PauseCircle,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import { addDays, getIsoWeekMonday } from '../lib/dateUtils';
import {
  evaluateWeeklyReview,
  type WeeklyReviewGrade,
} from '../lib/weeklyReview';

const GRADE_STROKE_CLASS: Record<WeeklyReviewGrade, string> = {
  excellent: 'stroke-emerald-500',
  good: 'stroke-[#1488DB]',
  fair: 'stroke-amber-500',
  needs_attention: 'stroke-rose-500',
  paused: 'stroke-[#1488DB]',
  no_data: 'stroke-slate-300 dark:stroke-slate-700',
};

const GRADE_TEXT_CLASS: Record<WeeklyReviewGrade, string> = {
  excellent: 'text-emerald-600 dark:text-emerald-400',
  good: 'text-[#030391] dark:text-[#38BDF8]',
  fair: 'text-amber-600 dark:text-amber-400',
  needs_attention: 'text-rose-600 dark:text-rose-400',
  paused: 'text-[#030391] dark:text-[#38BDF8]',
  no_data: 'text-slate-500 dark:text-slate-400',
};

function WeeklyScoreRing({
  score,
  grade,
}: {
  score: number;
  grade: WeeklyReviewGrade;
}) {
  const clamped = Math.min(100, Math.max(0, score));
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative flex h-22 w-22 shrink-0 items-center justify-center"
      aria-hidden={true}
    >
      <svg className="h-22 w-22 -rotate-90" viewBox="0 0 84 84">
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          strokeWidth="7"
          className="stroke-slate-200 dark:stroke-slate-800"
        />
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={`transition-all duration-700 ease-out ${GRADE_STROKE_CLASS[grade]}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {grade === 'paused' ? (
          <span className="text-[10px] font-extrabold uppercase leading-tight text-[#030391] dark:text-[#38BDF8]">
            Tạm
            <br />
            hoãn
          </span>
        ) : (
          <>
            <span
              className={`font-display text-2xl font-extrabold leading-none tabular-nums ${GRADE_TEXT_CLASS[grade]}`}
            >
              {score}
            </span>
            <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              /100
            </span>
          </>
        )}
      </div>
    </div>
  );
}

/** Evidence-backed weekly review dashboard analyzing workouts, nutrition, sleep, hydration, and weight trend. */
export function WeeklyReviewCard() {
  const { state, todayStr, macroTargets, actions } = useAppState();
  const currentMonday = getIsoWeekMonday(todayStr);
  const [selectedWeekMonday, setSelectedWeekMonday] =
    useState<string>(currentMonday);

  const effectiveMonday =
    selectedWeekMonday > currentMonday ? currentMonday : selectedWeekMonday;

  const report = useMemo(
    () =>
      evaluateWeeklyReview({
        state,
        macroTargets,
        weekMondayStr: effectiveMonday,
        todayStr,
      }),
    [state, macroTargets, effectiveMonday, todayStr],
  );

  const canGoNext = effectiveMonday < currentMonday;

  return (
    <section
      data-testid="weekly-review-section"
      className="card-surface p-5 sm:p-6 space-y-5"
    >
      {/* Header & Week Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1488DB]/15 text-[#030391] dark:text-[#38BDF8]">
            <CalendarRange className="h-5 w-5" aria-hidden={true} />
          </div>
          <div>
            <h2 className="font-display text-2xl font-extrabold uppercase leading-none tracking-wide text-slate-900 dark:text-white">
              Đánh giá tuần
            </h2>
            <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              {report.isCurrentWeek ? 'Tuần hiện tại' : 'Tuần trước đó'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-label="Tuần trước"
            onClick={() =>
              setSelectedWeekMonday(addDays(effectiveMonday, -7))
            }
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#1488DB]/50 transition-colors"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden={true} />
          </button>
          <span
            data-testid="weekly-review-range"
            className="font-display min-h-[44px] inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-extrabold tabular-nums text-slate-900 dark:text-white whitespace-nowrap"
          >
            {report.dateRangeLabel}
          </span>
          <button
            type="button"
            aria-label="Tuần sau"
            disabled={!canGoNext}
            onClick={() =>
              setSelectedWeekMonday(addDays(effectiveMonday, 7))
            }
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#1488DB]/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight className="h-5 w-5" aria-hidden={true} />
          </button>
          {!report.isCurrentWeek && (
            <button
              type="button"
              onClick={() => setSelectedWeekMonday(currentMonday)}
              className="min-h-[44px] cursor-pointer rounded-xl border border-[#1488DB]/40 bg-[#1488DB]/10 px-3 text-xs font-bold text-[#030391] dark:text-[#38BDF8] hover:bg-[#1488DB]/20 transition-colors whitespace-nowrap"
            >
              Tuần này
            </button>
          )}
          <button
            type="button"
            aria-pressed={report.isPaused}
            onClick={() => actions.togglePausedWeek(effectiveMonday)}
            className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors whitespace-nowrap ${
              report.isPaused
                ? 'border-[#1488DB] bg-[#1488DB]/20 text-[#030391] dark:text-[#38BDF8]'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#1488DB]/50'
            }`}
          >
            <PauseCircle className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>
              {report.isPaused ? 'Bỏ tạm hoãn tuần này' : 'Tạm hoãn tuần này'}
            </span>
          </button>
        </div>
      </div>

      {/* Score Ring & 4 Metric Tiles */}
      <div key={effectiveMonday} className="animate-enter space-y-5">
      {report.isPaused && (
        <div
          data-testid="weekly-paused-banner"
          className="flex items-start gap-2.5 rounded-xl border border-[#1488DB]/40 bg-[#1488DB]/12 px-4 py-3 text-xs font-medium text-[#030391] dark:text-sky-200"
        >
          <PauseCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden={true} />
          <p>
            Tuần này đang được <strong>tạm hoãn</strong> — không tính vào lộ trình
            52 tuần, không nhắc lịch tập và không làm đứt chuỗi tuần của bạn.
          </p>
        </div>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="card-muted flex items-center gap-4 p-4 sm:w-[270px] shrink-0">
          <WeeklyScoreRing score={report.score} grade={report.grade} />
          <div className="min-w-0 space-y-1">
            <p
              data-testid="weekly-review-score"
              className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 tabular-nums"
            >
              Điểm tuần: {report.score}/100
            </p>
            <p className="text-sm font-bold leading-snug text-slate-900 dark:text-white">
              {report.headline}
            </p>
            {report.metrics.weightDeltaKg !== null && (
              <span className="inline-flex rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold tabular-nums text-orange-700 dark:text-orange-300">
                Cân: {report.metrics.weightDeltaKg > 0 ? '+' : ''}
                {report.metrics.weightDeltaKg} kg
              </span>
            )}
          </div>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-2.5">
          <div className="card-muted card-interactive p-3 space-y-1">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-orange-700 dark:text-orange-400">
              <Dumbbell className="h-3.5 w-3.5" aria-hidden={true} />
              Tập luyện
            </p>
            <p className="font-display text-2xl font-extrabold leading-none tabular-nums text-slate-900 dark:text-white">
              {report.metrics.workoutsCompleted}/{report.metrics.workoutTarget}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {report.metrics.totalVolumeKg.toLocaleString('vi-VN')} kg tổng tạ
            </p>
          </div>

          <div className="card-muted card-interactive p-3 space-y-1">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
              <Utensils className="h-3.5 w-3.5" aria-hidden={true} />
              Ăn uống (TB)
            </p>
            <p className="font-display text-2xl font-extrabold leading-none tabular-nums text-slate-900 dark:text-white">
              {report.metrics.nutritionDaysLogged > 0
                ? `${report.metrics.avgProteinG}g P`
                : '—'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {report.metrics.nutritionDaysLogged > 0
                ? `${report.metrics.avgCalories} kcal • ${report.metrics.nutritionDaysLogged} ngày`
                : 'Chưa ghi ăn'}
            </p>
          </div>

          <div className="card-muted card-interactive p-3 space-y-1">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-violet-700 dark:text-violet-400">
              <Moon className="h-3.5 w-3.5" aria-hidden={true} />
              Giấc ngủ (TB)
            </p>
            <p className="font-display text-2xl font-extrabold leading-none tabular-nums text-slate-900 dark:text-white">
              {report.metrics.avgSleepHours !== null
                ? `${report.metrics.avgSleepHours}h`
                : '—'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {report.metrics.sleepDaysLogged > 0
                ? `${report.metrics.goodSleepDays}/${report.metrics.sleepDaysLogged} đêm ≥7h`
                : 'Chưa ghi ngủ'}
            </p>
          </div>

          <div className="card-muted card-interactive p-3 space-y-1">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-700 dark:text-sky-400">
              <Droplets className="h-3.5 w-3.5" aria-hidden={true} />
              Nước uống (TB)
            </p>
            <p className="font-display text-2xl font-extrabold leading-none tabular-nums text-slate-900 dark:text-white">
              {report.metrics.waterDaysLogged > 0
                ? `${report.metrics.avgWaterMl} ml`
                : '—'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Mục tiêu {report.metrics.waterTargetMl} ml
            </p>
          </div>
        </div>
      </div>

      {/* 7-Day Rhythm Strip */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Nhịp tuần T2 – CN
          </p>
          <div className="flex flex-wrap items-center gap-3 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-orange-500" aria-hidden={true} />
              Tập
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden={true} />
              Ăn
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-violet-500" aria-hidden={true} />
              Ngủ ≥7h
            </span>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {report.days.map((day) => {
            const isToday = day.date === todayStr;
            return (
              <div
                key={day.date}
                title={`${day.weekdayShort} (${day.date})`}
                className={`flex flex-col items-center gap-1.5 rounded-xl border py-2 px-1 transition-all duration-150 hover:scale-105 ${
                  isToday
                    ? 'border-[#1488DB] bg-[#1488DB]/10'
                    : day.isFuture
                      ? 'border-dashed border-slate-200 dark:border-slate-800 opacity-50'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B1222]/70'
                }`}
              >
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  {day.weekdayShort}
                </span>
                <div className="flex items-center gap-1" aria-hidden={true}>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      day.workedOut
                        ? 'bg-orange-500'
                        : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  />
                  <span
                    className={`h-2 w-2 rounded-full ${
                      day.loggedNutrition
                        ? 'bg-emerald-500'
                        : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  />
                  <span
                    className={`h-2 w-2 rounded-full ${
                      day.sleepHours !== null && day.sleepHours >= 7
                        ? 'bg-violet-500'
                        : day.sleepHours !== null && day.sleepHours < 6
                          ? 'bg-rose-500'
                          : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Evidence-based Insights or Empty State */}
      {!report.hasData ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/30 p-4 text-center text-xs font-medium text-slate-600 dark:text-slate-400">
          Ghi buổi tập, bữa ăn hoặc giờ ngủ trong tuần này để hệ thống tự phân
          tích ưu/nhược điểm và gợi ý cho tuần sau.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            {/* Strengths */}
            <div
              data-testid="weekly-strengths"
              className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2.5"
            >
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden={true} />
                Ưu điểm tuần này
              </h3>
              {report.strengths.length > 0 ? (
                <ul className="space-y-2">
                  {report.strengths.map((item) => (
                    <li key={item.title} className="space-y-0.5">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </p>
                      <p className="text-[11px] font-medium tabular-nums text-emerald-800 dark:text-emerald-300">
                        Dẫn chứng: {item.evidence}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  Chưa có trụ cột nào vượt chuẩn — hãy bắt đầu từ 1 thói quen dễ
                  nhất (nước hoặc giấc ngủ).
                </p>
              )}
            </div>

            {/* Weaknesses */}
            <div
              data-testid="weekly-weaknesses"
              className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2.5"
            >
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden={true} />
                Hạn chế cần sửa
              </h3>
              {report.weaknesses.length > 0 ? (
                <ul className="space-y-2">
                  {report.weaknesses.map((item) => (
                    <li key={item.title} className="space-y-0.5">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </p>
                      <p className="text-[11px] font-medium tabular-nums text-amber-900 dark:text-amber-300">
                        Dẫn chứng: {item.evidence}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  Không có điểm yếu nổi bật — duy trì phong độ rất tốt!
                </p>
              )}
            </div>
          </div>

          {/* Next Week Advice */}
          {report.nextWeekAdvice.length > 0 && (
            <div
              data-testid="weekly-advice"
              className="rounded-xl border border-[#1488DB]/35 bg-[#1488DB]/10 p-4 space-y-2.5"
            >
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#030391] dark:text-[#38BDF8]">
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden={true} />
                Lời khuyên cho tuần sau
              </h3>
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {report.nextWeekAdvice.map((tip) => (
                  <li
                    key={tip.title}
                    className="card-interactive rounded-xl border border-[#1488DB]/20 bg-white/85 dark:bg-[#0F172A]/85 p-3 space-y-1"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      {tip.title}
                    </p>
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {tip.action}
                    </p>
                    <span className="inline-flex rounded-full bg-[#1488DB]/12 px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#030391] dark:text-[#38BDF8]">
                      Dẫn chứng: {tip.evidence}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      </div>
    </section>
  );
}
