import { PHASE_DEFINITIONS } from '../data/exercises';
import type {
  NutritionLogEntry,
  PhaseNumber,
  ScheduleState,
  SessionsPerWeek,
  Weekday,
  WeeklySlot,
  WorkoutRecord,
} from '../types/domain';
import {
  addDays,
  diffWeeks,
  getIsoWeekMonday,
  getWeekday,
} from './dateUtils';

/** Returns true when the ISO week containing dateStr is marked paused. */
export function isWeekPaused(
  schedule: ScheduleState,
  dateStr: string,
): boolean {
  const monday = getIsoWeekMonday(dateStr);
  const paused = schedule.pausedWeekMondays;
  if (!paused || paused.length === 0) return false;
  return paused.some((entry) => getIsoWeekMonday(entry) === monday);
}

/** Toggles pause state for the ISO week containing dateStr, returning a sorted deduplicated list. */
export function togglePausedWeek(
  schedule: ScheduleState,
  dateStr: string,
): ScheduleState {
  const targetMonday = getIsoWeekMonday(dateStr);
  const normalizedSet = new Set(
    (schedule.pausedWeekMondays ?? []).map((entry) => getIsoWeekMonday(entry)),
  );
  if (normalizedSet.has(targetMonday)) {
    normalizedSet.delete(targetMonday);
  } else {
    normalizedSet.add(targetMonday);
  }
  return {
    ...schedule,
    pausedWeekMondays: Array.from(normalizedSet).sort((a, b) =>
      a.localeCompare(b),
    ),
  };
}

/** Computes the 1-based active training week number excluding any paused weeks up to todayStr. */
export function getEffectiveTrainingWeekNumber(
  startDateStr: string,
  todayStr: string,
  pausedWeekMondays?: string[],
): number {
  const startMonday = getIsoWeekMonday(startDateStr);
  const todayMonday = getIsoWeekMonday(todayStr);
  const rawDiff = diffWeeks(startMonday, todayMonday);
  if (rawDiff < 0) return 1;

  if (!pausedWeekMondays || pausedWeekMondays.length === 0) {
    return rawDiff + 1;
  }

  const pausedSet = new Set(
    pausedWeekMondays.map((entry) => getIsoWeekMonday(entry)),
  );
  let pausedCount = 0;
  for (const monday of pausedSet) {
    if (monday >= startMonday && monday <= todayMonday) {
      pausedCount += 1;
    }
  }
  return Math.max(1, rawDiff + 1 - pausedCount);
}

const DEFAULT_WEEKDAYS_BY_SESSIONS: Record<SessionsPerWeek, readonly Weekday[]> = {
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 5, 6],
};

const SPLIT_TEMPLATES_BY_SESSIONS: Record<SessionsPerWeek, readonly string[]> = {
  2: ['fb_compact_a', 'fb_compact_b'],
  3: ['fb_a', 'fb_b', 'fb_a'],
  4: ['upper_a', 'lower_a', 'upper_b', 'lower_b'],
  5: ['ul5_upper', 'ul5_lower', 'ppl_push', 'ppl_pull', 'ppl_legs'],
};

const DELOAD_WEEKS_BY_PHASE: Record<PhaseNumber, number | null> = {
  1: null,
  2: 8,
  3: 6,
  4: 8,
};

const PHASE_ORDER_DESC: readonly PhaseNumber[] = [4, 3, 2, 1];

/** Returns balanced default weekdays (Mon=1..Sat=6, Sun=0) for 2–5 sessions/week. */
export function getDefaultWeekdays(sessionsPerWeek: SessionsPerWeek): Weekday[] {
  return [...DEFAULT_WEEKDAYS_BY_SESSIONS[sessionsPerWeek]];
}

/** Returns the ordered workout template IDs for 2–5 sessions/week. */
export function getSplitTemplateIds(sessionsPerWeek: SessionsPerWeek): string[] {
  return [...SPLIT_TEMPLATES_BY_SESSIONS[sessionsPerWeek]];
}

/** Builds a weekly schedule of slots with default weekdays, templates, and times. */
export function buildWeeklySlots(
  sessionsPerWeek: SessionsPerWeek,
  defaultStartTime = '17:00',
  defaultEndTime = '18:00',
): WeeklySlot[] {
  const weekdays = getDefaultWeekdays(sessionsPerWeek);
  const templateIds = getSplitTemplateIds(sessionsPerWeek);

  return weekdays.map((weekday, index) => ({
    id: `slot_${index + 1}`,
    weekday,
    templateId: templateIds[index],
    startTime: defaultStartTime,
    endTime: defaultEndTime,
  }));
}

/** Resolves the scheduled workout for a local YYYY-MM-DD date, including A/B alternation and deload flag. */
export function resolveWorkoutForDate(
  schedule: ScheduleState,
  dateStr: string,
): {
  slot: WeeklySlot;
  templateId: string;
  isExamMode: boolean;
  isDeloadSuggested: boolean;
} | null {
  if (isWeekPaused(schedule, dateStr)) {
    return null;
  }

  const weekday = getWeekday(dateStr);
  const slot = schedule.weeklySlots.find((item) => item.weekday === weekday);
  if (!slot) {
    return null;
  }

  let templateId = slot.templateId;
  if (!schedule.examWeekMode && schedule.sessionsPerWeek === 3) {
    const monday = getIsoWeekMonday(dateStr);
    const anchorMonday = getIsoWeekMonday(schedule.abAnchorWeekMonday);
    const rawDiff = diffWeeks(anchorMonday, monday);
    let activeDiff = Math.abs(rawDiff);
    if (schedule.pausedWeekMondays && schedule.pausedWeekMondays.length > 0) {
      const pausedSet = new Set(
        schedule.pausedWeekMondays.map((entry) => getIsoWeekMonday(entry)),
      );
      let pausedBetween = 0;
      const low = rawDiff >= 0 ? anchorMonday : monday;
      const high = rawDiff >= 0 ? monday : anchorMonday;
      for (const pMonday of pausedSet) {
        if (pMonday >= low && pMonday < high) {
          pausedBetween += 1;
        }
      }
      activeDiff = Math.max(0, activeDiff - pausedBetween);
    }
    const isOddWeek = activeDiff % 2 === 1;
    if (isOddWeek) {
      if (templateId === 'fb_a') {
        templateId = 'fb_b';
      } else if (templateId === 'fb_b') {
        templateId = 'fb_a';
      }
    }
  }

  return {
    slot,
    templateId,
    isExamMode: schedule.examWeekMode,
    isDeloadSuggested: shouldSuggestDeload(schedule, dateStr),
  };
}

function withWeeklyTargetSnapshot(
  schedule: ScheduleState,
  currentMonday: string,
  nextTarget: number,
): Record<string, number> {
  const previousActiveTarget = schedule.examWeekMode
    ? 2
    : schedule.sessionsPerWeek;
  const nextSnapshots: Record<string, number> = {
    ...schedule.weeklyTargetsByWeek,
  };

  const priorMondays = Object.keys(nextSnapshots).filter(
    (monday) => diffWeeks(monday, currentMonday) > 0,
  );
  if (priorMondays.length > 0) {
    priorMondays.sort((a, b) => diffWeeks(a, b));
    const latestPriorMonday = getIsoWeekMonday(priorMondays[0]);
    const gapWeeks = diffWeeks(latestPriorMonday, currentMonday);
    for (let weekOffset = 1; weekOffset < gapWeeks; weekOffset += 1) {
      const missingMonday = addDays(latestPriorMonday, weekOffset * 7);
      if (nextSnapshots[missingMonday] === undefined) {
        nextSnapshots[missingMonday] = previousActiveTarget;
      }
    }
  }

  nextSnapshots[currentMonday] = nextTarget;
  return nextSnapshots;
}

/** Enables or disables 2-day Exam Week mode without altering past weeks' target snapshots. */
export function toggleExamWeekMode(
  schedule: ScheduleState,
  enabled: boolean,
  todayStr: string,
): ScheduleState {
  const currentMonday = getIsoWeekMonday(todayStr);
  const weeklyTargetsByWeek = withWeeklyTargetSnapshot(
    schedule,
    currentMonday,
    enabled ? 2 : schedule.sessionsPerWeek,
  );

  if (enabled) {
    const savedSlotsBeforeExam = schedule.examWeekMode
      ? schedule.savedSlotsBeforeExam
      : schedule.weeklySlots.map((slot) => ({ ...slot }));

    return {
      ...schedule,
      examWeekMode: true,
      savedSlotsBeforeExam,
      weeklySlots: buildWeeklySlots(
        2,
        schedule.defaultStartTime,
        schedule.defaultEndTime,
      ),
      weeklyTargetsByWeek,
    };
  }

  const restoredSlots = schedule.examWeekMode
    ? (schedule.savedSlotsBeforeExam?.map((slot) => ({ ...slot })) ??
      buildWeeklySlots(
        schedule.sessionsPerWeek,
        schedule.defaultStartTime,
        schedule.defaultEndTime,
      ))
    : schedule.weeklySlots.map((slot) => ({ ...slot }));

  return {
    ...schedule,
    examWeekMode: false,
    savedSlotsBeforeExam: null,
    weeklySlots: restoredSlots,
    weeklyTargetsByWeek,
  };
}

/** Updates target sessions per week and current week snapshot while keeping past weeks intact. */
export function updateSessionsPerWeek(
  schedule: ScheduleState,
  sessionsPerWeek: SessionsPerWeek,
  todayStr: string,
): ScheduleState {
  const currentMonday = getIsoWeekMonday(todayStr);
  const nextSlots = buildWeeklySlots(
    sessionsPerWeek,
    schedule.defaultStartTime,
    schedule.defaultEndTime,
  );
  const weeklyTargetsByWeek = withWeeklyTargetSnapshot(
    schedule,
    currentMonday,
    schedule.examWeekMode ? 2 : sessionsPerWeek,
  );

  if (schedule.examWeekMode) {
    return {
      ...schedule,
      sessionsPerWeek,
      savedSlotsBeforeExam: nextSlots,
      weeklyTargetsByWeek,
    };
  }

  return {
    ...schedule,
    sessionsPerWeek,
    weeklySlots: nextSlots,
    weeklyTargetsByWeek,
  };
}

/** Returns a phase advancement prompt at Weeks 5, 17, or 37 unless already in or dismissed for that phase. */
export function getPhaseAdvancePrompt(
  schedule: ScheduleState,
  startDateStr: string,
  todayStr: string,
): { suggestedPhase: PhaseNumber; currentWeek: number; label: string } | null {
  const currentWeek = getEffectiveTrainingWeekNumber(
    startDateStr,
    todayStr,
    schedule.pausedWeekMondays,
  );
  const suggestedPhase =
    PHASE_ORDER_DESC.find(
      (phase) => currentWeek >= PHASE_DEFINITIONS[phase].weekRange[0],
    ) ?? 1;

  if (
    suggestedPhase <= schedule.currentPhase ||
    schedule.dismissedPhasePromptForPhase === suggestedPhase
  ) {
    return null;
  }

  return {
    suggestedPhase,
    currentWeek,
    label: `Giai đoạn ${suggestedPhase}: ${PHASE_DEFINITIONS[suggestedPhase].title}`,
  };
}

/** Suggests a deload week after >= 6 weeks in Phase 3 or >= 8 weeks in Phases 2 & 4 (never in Phase 1). */
export function shouldSuggestDeload(
  schedule: ScheduleState,
  todayStr: string,
): boolean {
  const thresholdWeeks = DELOAD_WEEKS_BY_PHASE[schedule.currentPhase];
  if (thresholdWeeks === null) {
    return false;
  }

  const baselineMonday = getIsoWeekMonday(
    schedule.lastDeloadWeekMonday ?? schedule.abAnchorWeekMonday,
  );
  const todayMonday = getIsoWeekMonday(todayStr);
  const rawDiff = diffWeeks(baselineMonday, todayMonday);
  if (rawDiff <= 0) return false;

  const pausedSet = new Set(
    (schedule.pausedWeekMondays ?? []).map((entry) => getIsoWeekMonday(entry)),
  );
  let pausedCount = 0;
  for (const monday of pausedSet) {
    if (monday >= baselineMonday && monday < todayMonday) {
      pausedCount += 1;
    }
  }
  return rawDiff - pausedCount >= thresholdWeeks;
}

function isPartialFirstWeek(startDateStr: string): boolean {
  const startWeekday = getWeekday(startDateStr);
  return startWeekday >= 4 || startWeekday === 0;
}

/** Computes weekly goal streak, daily check-in streak, and current week completion counts. */
export function computeStreaks(
  schedule: ScheduleState,
  workoutHistory: WorkoutRecord[],
  nutritionLogsByDate: Record<string, NutritionLogEntry[]>,
  startDateStr: string,
  todayStr: string,
): {
  weeklyStreak: number;
  dailyCheckInStreak: number;
  completedThisWeek: number;
  targetThisWeek: number;
} {
  const currentMonday = getIsoWeekMonday(todayStr);
  const startMonday = getIsoWeekMonday(startDateStr);

  const workoutsByMonday = new Map<string, number>();
  const checkInDates = new Set<string>();

  for (const workout of workoutHistory) {
    const monday = getIsoWeekMonday(workout.date);
    workoutsByMonday.set(monday, (workoutsByMonday.get(monday) ?? 0) + 1);
    checkInDates.add(workout.date);
  }

  for (const [dateStr, entries] of Object.entries(nutritionLogsByDate)) {
    if (entries.length > 0) {
      checkInDates.add(dateStr);
    }
  }

  const completedThisWeek = workoutsByMonday.get(currentMonday) ?? 0;
  const targetThisWeek = schedule.examWeekMode ? 2 : schedule.sessionsPerWeek;
  const pausedSet = new Set(
    (schedule.pausedWeekMondays ?? []).map((entry) => getIsoWeekMonday(entry)),
  );

  let weeklyStreak = 0;
  if (diffWeeks(startMonday, currentMonday) >= 0) {
    if (!pausedSet.has(currentMonday) && completedThisWeek >= targetThisWeek) {
      weeklyStreak += 1;
    }

    let cursorMonday = addDays(currentMonday, -7);
    while (diffWeeks(startMonday, cursorMonday) >= 0) {
      if (pausedSet.has(cursorMonday)) {
        cursorMonday = addDays(cursorMonday, -7);
        continue;
      }

      const completed = workoutsByMonday.get(cursorMonday) ?? 0;
      const target =
        schedule.weeklyTargetsByWeek[cursorMonday] ?? schedule.sessionsPerWeek;

      if (completed >= target) {
        weeklyStreak += 1;
      } else if (
        cursorMonday === startMonday &&
        isPartialFirstWeek(startDateStr)
      ) {
        cursorMonday = addDays(cursorMonday, -7);
        continue;
      } else {
        break;
      }

      cursorMonday = addDays(cursorMonday, -7);
    }
  }

  let dailyCheckInStreak = 0;
  let dateCursor = checkInDates.has(todayStr)
    ? todayStr
    : addDays(todayStr, -1);

  while (checkInDates.has(dateCursor)) {
    dailyCheckInStreak += 1;
    dateCursor = addDays(dateCursor, -1);
  }

  return {
    weeklyStreak,
    dailyCheckInStreak,
    completedThisWeek,
    targetThisWeek,
  };
}
