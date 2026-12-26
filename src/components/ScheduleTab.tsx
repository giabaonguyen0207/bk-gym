import {
  AlertTriangle,
  Bell,
  Calendar,
  CalendarPlus,
  Download,
  ExternalLink,
  Play,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import {
  PHASE_DEFINITIONS,
  WORKOUT_TEMPLATES_BY_ID,
} from '../data/exercises';
import { useBrowserReminders } from '../hooks/useBrowserReminders';
import {
  buildGoogleCalendarEventUrl,
  formatExerciseSummary,
  generateWeeklyIcs,
  GOOGLE_CALENDAR_IMPORT_URL,
  isValidTimeHhMm,
} from '../lib/calendarExporter';
import { addDays, diffWeeks, getIsoWeekMonday } from '../lib/dateUtils';
import { resolveWorkoutForDate } from '../lib/scheduleEngine';
import type { SessionsPerWeek, Weekday } from '../types/domain';
import { WorkoutRunner } from './WorkoutRunner';

const WEEKDAY_OPTIONS: ReadonlyArray<{ value: Weekday; label: string }> = [
  { value: 1, label: 'Thứ 2' },
  { value: 2, label: 'Thứ 3' },
  { value: 3, label: 'Thứ 4' },
  { value: 4, label: 'Thứ 5' },
  { value: 5, label: 'Thứ 6' },
  { value: 6, label: 'Thứ 7' },
  { value: 0, label: 'Chủ nhật' },
];

const SESSION_COUNT_OPTIONS: readonly SessionsPerWeek[] = [2, 3, 4, 5];

function dateForWeekdayInIsoWeek(weekMonday: string, weekday: Weekday): string {
  const offsetFromMonday = weekday === 0 ? 6 : weekday - 1;
  return addDays(weekMonday, offsetFromMonday);
}

function swapAbTemplateId(templateId: string): string {
  if (templateId === 'fb_a') return 'fb_b';
  if (templateId === 'fb_b') return 'fb_a';
  return templateId;
}

/** Tab 2 ("Lịch & Tập"): schedule builder, Google Calendar sync, browser reminders, and WorkoutRunner host. */
export function ScheduleTab({
  activeWorkoutId,
  onStartWorkout,
  onExitWorkout,
  reminderControl,
}: {
  activeWorkoutId: string | null;
  onStartWorkout: (templateId: string) => void;
  onExitWorkout: () => void;
  reminderControl?: ReturnType<typeof useBrowserReminders>;
}) {
  const { state, todayStr, actions } = useAppState();
  const { schedule, uiPreferences } = state;

  // Read browser support & permission cleanly without duplicating timers when App.tsx runs global reminders
  const fallbackReminder = useBrowserReminders(schedule, false, todayStr);
  const reminder = reminderControl ?? fallbackReminder;

  const [sharedStartTime, setSharedStartTime] = useState(
    schedule.defaultStartTime,
  );
  const [sharedEndTime, setSharedEndTime] = useState(schedule.defaultEndTime);
  const [defaultTimeError, setDefaultTimeError] = useState<string | null>(null);
  const [slotTimeErrors, setSlotTimeErrors] = useState<Record<string, string>>(
    {},
  );
  const [permissionDeniedHint, setPermissionDeniedHint] = useState(false);

  useEffect(() => {
    setSharedStartTime(schedule.defaultStartTime);
    setSharedEndTime(schedule.defaultEndTime);
  }, [schedule.defaultStartTime, schedule.defaultEndTime]);

  if (activeWorkoutId !== null) {
    return (
      <WorkoutRunner
        templateId={activeWorkoutId}
        onFinish={(record) => {
          actions.recordWorkout(record);
          onExitWorkout();
        }}
        onCancel={onExitWorkout}
      />
    );
  }

  const phaseDef = PHASE_DEFINITIONS[schedule.currentPhase];
  const todayMonday = getIsoWeekMonday(todayStr);
  const anchorMonday = getIsoWeekMonday(schedule.abAnchorWeekMonday);
  const isTodayOddWeek =
    Math.abs(diffWeeks(anchorMonday, todayMonday)) % 2 === 1;
  const isAlternatingAb =
    !schedule.examWeekMode && schedule.sessionsPerWeek === 3;

  const weekAMonday = isTodayOddWeek
    ? addDays(todayMonday, -7)
    : todayMonday;
  const weekBMonday = addDays(weekAMonday, 7);

  // Detect duplicate weekdays across weeklySlots
  const weekdayCounts = new Map<Weekday, number>();
  for (const slot of schedule.weeklySlots) {
    weekdayCounts.set(slot.weekday, (weekdayCounts.get(slot.weekday) ?? 0) + 1);
  }
  const hasDuplicateWeekday = Array.from(weekdayCounts.values()).some(
    (count) => count > 1,
  );

  const handleDownloadIcs = () => {
    const icsContent = generateWeeklyIcs(schedule, todayStr);
    const blob = new Blob([icsContent], {
      type: 'text/calendar;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'bk-gym-coach-lich-tap.ics';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  };

  const handleApplyTimeToAll = () => {
    const start = sharedStartTime.trim();
    const end = sharedEndTime.trim();
    if (!isValidTimeHhMm(start) || !isValidTimeHhMm(end) || start >= end) {
      setDefaultTimeError(
        'Khung giờ không hợp lệ. Giờ kết thúc phải sau giờ bắt đầu.',
      );
      return;
    }
    setDefaultTimeError(null);
    setSlotTimeErrors({});
    actions.applyTimeToAllSlots(start, end);
  };

  const handleSlotTimeChange = (
    slotId: string,
    field: 'startTime' | 'endTime',
    nextValue: string,
    currentStart: string,
    currentEnd: string,
  ) => {
    const nextStart = (field === 'startTime' ? nextValue : currentStart).trim();
    const nextEnd = (field === 'endTime' ? nextValue : currentEnd).trim();
    if (
      !isValidTimeHhMm(nextStart) ||
      !isValidTimeHhMm(nextEnd) ||
      nextStart >= nextEnd
    ) {
      setSlotTimeErrors((prev) => ({
        ...prev,
        [slotId]: 'Khung giờ không hợp lệ. Giờ kết thúc phải sau giờ bắt đầu.',
      }));
      return;
    }
    setSlotTimeErrors((prev) => {
      if (!(slotId in prev)) return prev;
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
    actions.updateSlot(slotId, { [field]: nextValue.trim() });
  };

  const handleToggleBrowserNotifications = async () => {
    setPermissionDeniedHint(false);
    const currentlyEnabled =
      uiPreferences.browserNotificationsEnabled &&
      reminder.permission === 'granted';

    if (currentlyEnabled) {
      actions.setBrowserNotifications(false);
      return;
    }

    if (reminder.permission === 'granted') {
      actions.setBrowserNotifications(true);
      return;
    }

    if (reminder.permission === 'default') {
      const nextPermission = await reminder.requestPermission();
      if (nextPermission === 'granted') {
        actions.setBrowserNotifications(true);
      } else {
        setPermissionDeniedHint(true);
      }
      return;
    }

    setPermissionDeniedHint(true);
  };

  const notificationsOn =
    reminder.supported &&
    reminder.permission === 'granted' &&
    uiPreferences.browserNotificationsEnabled;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Lịch &amp; Tập
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Giai đoạn {phaseDef.number}: {phaseDef.title} • {phaseDef.repRestNote}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <Calendar className="h-3.5 w-3.5" />
          {schedule.examWeekMode
            ? 'Tuần thi: 2 buổi/tuần'
            : `${schedule.sessionsPerWeek} buổi/tuần`}
        </span>
      </header>

      {/* Schedule Config Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-5">
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Số buổi tập mỗi tuần
          </h2>
          <div className="grid grid-cols-4 gap-2">
            {SESSION_COUNT_OPTIONS.map((count) => {
              const isSelected = schedule.sessionsPerWeek === count;
              return (
                <button
                  key={count}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => actions.setSessionsPerWeek(count)}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {count} buổi
                </button>
              );
            })}
          </div>
          {schedule.examWeekMode && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Đang bật Chế độ Tuần thi (2 buổi rút gọn). Lịch {schedule.sessionsPerWeek} buổi/tuần của bạn đã được lưu lại và sẽ khôi phục khi tắt.
            </p>
          )}
        </div>

        {/* Exam Week Mode Switch */}
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-4 py-3">
          <div>
            <span
              id="exam-week-label"
              className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Chế độ Tuần thi (2 buổi)
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Chuyển nhanh sang 2 buổi Full Body ~40 phút để giữ cơ mùa thi Bách Khoa.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={schedule.examWeekMode}
            aria-labelledby="exam-week-label"
            onClick={() => actions.setExamWeekMode(!schedule.examWeekMode)}
            className={`relative inline-flex min-h-[44px] w-16 shrink-0 items-center rounded-full px-1 transition-colors ${
              schedule.examWeekMode
                ? 'bg-emerald-600 justify-end'
                : 'bg-slate-300 dark:bg-slate-700 justify-start'
            }`}
          >
            <span className="h-7 w-7 rounded-full bg-white shadow-sm" />
          </button>
        </div>

        {/* Default Time Range & Apply to All */}
        <div className="space-y-2.5 border-t border-slate-200 dark:border-slate-800 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Khung giờ tập mặc định
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex-1 min-w-[120px] space-y-1">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Giờ bắt đầu mặc định
              </span>
              <input
                type="time"
                aria-label="Giờ bắt đầu mặc định"
                value={sharedStartTime}
                onChange={(e) => setSharedStartTime(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-medium text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="flex-1 min-w-[120px] space-y-1">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Giờ kết thúc mặc định
              </span>
              <input
                type="time"
                aria-label="Giờ kết thúc mặc định"
                value={sharedEndTime}
                onChange={(e) => setSharedEndTime(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-medium text-slate-900 dark:text-slate-100"
              />
            </label>
            <button
              type="button"
              onClick={handleApplyTimeToAll}
              className="min-h-[44px] rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
            >
              Áp dụng khung giờ cho tất cả các buổi
            </button>
          </div>
          {defaultTimeError && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {defaultTimeError}
            </p>
          )}
        </div>
      </section>

      {/* Weekly Slots List */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Lịch tập chi tiết trong tuần
          </h2>
          {isAlternatingAb && (
            <span className="rounded-full bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-700 dark:text-sky-300">
              Đang hiển thị theo {isTodayOddWeek ? 'Tuần B (lẻ)' : 'Tuần A (chẵn)'}
            </span>
          )}
        </div>

        {hasDuplicateWeekday && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-3 text-sm font-medium text-amber-800 dark:text-amber-200"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Trùng thứ trong tuần — có 2 buổi đang chọn cùng một ngày. Hãy đổi ngày để tập đều và không bị đè lịch.
            </span>
          </div>
        )}

        <div className="space-y-3">
          {schedule.weeklySlots.map((slot, index) => {
            const slotDateStr = dateForWeekdayInIsoWeek(
              todayMonday,
              slot.weekday,
            );
            const resolved = resolveWorkoutForDate(schedule, slotDateStr);
            const displayTemplateId =
              resolved && resolved.slot.id === slot.id
                ? resolved.templateId
                : isAlternatingAb && isTodayOddWeek
                  ? swapAbTemplateId(slot.templateId)
                  : slot.templateId;

            const displayTemplate = WORKOUT_TEMPLATES_BY_ID[displayTemplateId];
            const isDuplicate = (weekdayCounts.get(slot.weekday) ?? 0) > 1;

            const weekATemplate = WORKOUT_TEMPLATES_BY_ID[slot.templateId];
            const weekBTemplateId = swapAbTemplateId(slot.templateId);
            const weekBTemplate = WORKOUT_TEMPLATES_BY_ID[weekBTemplateId];

            const singleGoogleUrl = buildGoogleCalendarEventUrl({
              title: `BK Gym • ${
                WORKOUT_TEMPLATES_BY_ID[slot.templateId]?.title ??
                slot.templateId
              }`,
              weekday: slot.weekday,
              startTime: slot.startTime,
              endTime: slot.endTime,
              details: WORKOUT_TEMPLATES_BY_ID[slot.templateId]
                ? formatExerciseSummary(
                    WORKOUT_TEMPLATES_BY_ID[slot.templateId],
                    schedule.currentPhase,
                  )
                : slot.templateId,
              interval: 1,
              anchorDateStr: todayMonday,
            });

            const weekAGoogleUrl = isAlternatingAb
              ? buildGoogleCalendarEventUrl({
                  title: `BK Gym • ${weekATemplate?.title ?? slot.templateId}`,
                  weekday: slot.weekday,
                  startTime: slot.startTime,
                  endTime: slot.endTime,
                  details: weekATemplate
                    ? formatExerciseSummary(
                        weekATemplate,
                        schedule.currentPhase,
                      )
                    : slot.templateId,
                  interval: 2,
                  anchorDateStr: weekAMonday,
                })
              : null;

            const weekBGoogleUrl = isAlternatingAb
              ? buildGoogleCalendarEventUrl({
                  title: `BK Gym • ${weekBTemplate?.title ?? weekBTemplateId}`,
                  weekday: slot.weekday,
                  startTime: slot.startTime,
                  endTime: slot.endTime,
                  details: weekBTemplate
                    ? formatExerciseSummary(
                        weekBTemplate,
                        schedule.currentPhase,
                      )
                    : weekBTemplateId,
                  interval: 2,
                  anchorDateStr: weekBMonday,
                })
              : null;

            return (
              <article
                key={slot.id}
                data-testid="schedule-slot-card"
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                        Buổi {index + 1}
                      </span>
                      {isDuplicate && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          <AlertTriangle className="h-3 w-3" />
                          Trùng thứ
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {displayTemplate?.title ?? displayTemplateId}
                    </h3>
                    {displayTemplate && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {displayTemplate.focus} • ~{displayTemplate.estimatedMinutes} phút
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onStartWorkout(displayTemplateId)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors"
                  >
                    <Play className="h-4 w-4" />
                    Tập buổi này
                  </button>
                </div>

                {/* Editable Weekday & Time Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Ngày tập buổi {index + 1}
                    </span>
                    <select
                      aria-label={`Ngày tập buổi ${index + 1}`}
                      value={slot.weekday}
                      onChange={(e) =>
                        actions.updateSlot(slot.id, {
                          weekday: Number(e.target.value) as Weekday,
                        })
                      }
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium text-slate-900 dark:text-slate-100"
                    >
                      {WEEKDAY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Giờ bắt đầu buổi {index + 1}
                    </span>
                    <input
                      type="time"
                      aria-label={`Giờ bắt đầu buổi ${index + 1}`}
                      value={slot.startTime}
                      onChange={(e) =>
                        handleSlotTimeChange(
                          slot.id,
                          'startTime',
                          e.target.value,
                          slot.startTime,
                          slot.endTime,
                        )
                      }
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium text-slate-900 dark:text-slate-100"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Giờ kết thúc buổi {index + 1}
                    </span>
                    <input
                      type="time"
                      aria-label={`Giờ kết thúc buổi ${index + 1}`}
                      value={slot.endTime}
                      onChange={(e) =>
                        handleSlotTimeChange(
                          slot.id,
                          'endTime',
                          e.target.value,
                          slot.startTime,
                          slot.endTime,
                        )
                      }
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>

                {slotTimeErrors[slot.id] && (
                  <p
                    role="alert"
                    className="text-xs font-medium text-rose-600 dark:text-rose-400"
                  >
                    {slotTimeErrors[slot.id]}
                  </p>
                )}

                {/* Per-slot Google Calendar Deep Links */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {isAlternatingAb && weekAGoogleUrl && weekBGoogleUrl ? (
                    <>
                      <a
                        href={weekAGoogleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300"
                      >
                        <CalendarPlus className="h-4 w-4" />
                        + Google Lịch • Tuần A
                      </a>
                      <a
                        href={weekBGoogleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300"
                      >
                        <CalendarPlus className="h-4 w-4" />
                        + Google Lịch • Tuần B
                      </a>
                    </>
                  ) : (
                    <a
                      href={singleGoogleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300"
                    >
                      <CalendarPlus className="h-4 w-4" />
                      + Google Lịch
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Google Calendar Batch Export Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Đồng bộ Google Calendar (nhắc trước 30 &amp; 10 phút)
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Xuất toàn bộ lịch tập hằng tuần kèm danh sách bài tập vào Google Calendar để nhận thông báo ổn định trên cả điện thoại và laptop.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadIcs}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors"
          >
            <Download className="h-4 w-4" />
            Tải file lịch cho Google Lịch (.ics)
          </button>

          <a
            href={GOOGLE_CALENDAR_IMPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <ExternalLink className="h-4 w-4" />
            Mở trang nhập Google Calendar
          </a>
        </div>

        <p className="rounded-xl bg-sky-500/10 border border-sky-500/20 px-4 py-3 text-xs leading-relaxed text-sky-900 dark:text-sky-200">
          Mẹo gọn: Trong Google Calendar, bạn nên tạo một lịch phụ riêng tên là{' '}
          <strong>Tập Gym</strong> rồi nhập file <code>.ics</code> vào lịch đó để không bị lẫn với lịch học Bách Khoa và dễ bật/tắt khi cần.
        </p>
      </section>

      {/* Browser Notifications Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="browser-notify-label"
                className="text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                Nhắc lịch trên trình duyệt (PC)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Gửi thông báo trước buổi tập 30 phút và 10 phút khi tab trình duyệt đang mở.
              </p>
            </div>
          </div>

          {reminder.supported && (
            <button
              type="button"
              role="switch"
              aria-checked={notificationsOn}
              aria-labelledby="browser-notify-label"
              onClick={() => void handleToggleBrowserNotifications()}
              className={`relative inline-flex min-h-[44px] w-16 shrink-0 items-center rounded-full px-1 transition-colors ${
                notificationsOn
                  ? 'bg-emerald-600 justify-end'
                  : 'bg-slate-300 dark:bg-slate-700 justify-start'
              }`}
            >
              <span className="h-7 w-7 rounded-full bg-white shadow-sm" />
            </button>
          )}
        </div>

        {!reminder.supported && (
          <p className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
            Trình duyệt này chưa hỗ trợ thông báo web. Bạn hãy dùng tính năng{' '}
            <strong>Google Calendar</strong> (tải file <code>.ics</code> hoặc bấm{' '}
            <strong>+ Google Lịch</strong>) ở trên để nhận nhắc nhở ổn định trên điện thoại và máy tính.
          </p>
        )}

        {reminder.supported &&
          (reminder.permission === 'denied' || permissionDeniedHint) && (
            <p className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
              Quyền thông báo đang bị chặn trên trình duyệt. Hãy bật lại trong phần cài đặt trang web hoặc dùng đồng bộ Google Calendar ở trên.
            </p>
          )}
      </section>
    </div>
  );
}
