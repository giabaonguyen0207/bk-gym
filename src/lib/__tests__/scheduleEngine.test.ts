import { describe, expect, it } from 'vitest';
import type {
  NutritionLogEntry,
  ScheduleState,
  WorkoutRecord,
} from '../../types/domain';
import {
  buildWeeklySlots,
  computeStreaks,
  getDefaultWeekdays,
  getEffectiveTrainingWeekNumber,
  getPhaseAdvancePrompt,
  getSplitTemplateIds,
  isWeekPaused,
  resolveWorkoutForDate,
  shouldSuggestDeload,
  toggleExamWeekMode,
  togglePausedWeek,
  updateSessionsPerWeek,
} from '../scheduleEngine';

function makeSchedule(overrides: Partial<ScheduleState> = {}): ScheduleState {
  const sessionsPerWeek = overrides.sessionsPerWeek ?? 3;
  const defaultStartTime = overrides.defaultStartTime ?? '17:00';
  const defaultEndTime = overrides.defaultEndTime ?? '18:00';
  const abAnchorWeekMonday = overrides.abAnchorWeekMonday ?? '2026-12-21';

  return {
    currentPhase: 1,
    dismissedPhasePromptForPhase: null,
    examWeekMode: false,
    sessionsPerWeek,
    defaultStartTime,
    defaultEndTime,
    weeklySlots: buildWeeklySlots(
      sessionsPerWeek,
      defaultStartTime,
      defaultEndTime,
    ),
    savedSlotsBeforeExam: null,
    abAnchorWeekMonday,
    lastDeloadWeekMonday: null,
    weeklyTargetsByWeek: {
      [abAnchorWeekMonday]: sessionsPerWeek,
    },
    ...overrides,
  };
}

function makeWorkout(date: string, templateId = 'fb_a'): WorkoutRecord {
  return {
    id: `w_${date}_${templateId}`,
    date,
    templateId,
    title: 'Buổi tập',
    durationMinutes: 50,
    totalVolumeKg: 2500,
    exercises: [],
    completedAt: `${date}T18:00:00`,
  };
}

function makeNutritionEntry(date: string): NutritionLogEntry {
  return {
    id: `n_${date}`,
    foodId: 'com_trang',
    name: 'Cơm trắng',
    servingLabel: '1 chén vừa',
    slot: 'lunch',
    context: 'home',
    multiplier: 1,
    calories: 195,
    proteinG: 4,
    carbsG: 43,
    fatG: 0.5,
    loggedAt: `${date}T12:00:00`,
  };
}

describe('scheduleEngine', () => {
  it('returns balanced default weekdays for 2 to 5 sessions per week', () => {
    expect(getDefaultWeekdays(2)).toEqual([1, 4]);
    expect(getDefaultWeekdays(3)).toEqual([1, 3, 5]);
    expect(getDefaultWeekdays(4)).toEqual([1, 2, 4, 5]);
    expect(getDefaultWeekdays(5)).toEqual([1, 2, 3, 5, 6]);

    const copy = getDefaultWeekdays(3);
    copy.push(0);
    expect(getDefaultWeekdays(3)).toEqual([1, 3, 5]);
  });

  it('returns split template IDs for 2 to 5 sessions per week', () => {
    expect(getSplitTemplateIds(2)).toEqual(['fb_compact_a', 'fb_compact_b']);
    expect(getSplitTemplateIds(3)).toEqual(['fb_a', 'fb_b', 'fb_a']);
    expect(getSplitTemplateIds(4)).toEqual([
      'upper_a',
      'lower_a',
      'upper_b',
      'lower_b',
    ]);
    expect(getSplitTemplateIds(5)).toEqual([
      'ul5_upper',
      'ul5_lower',
      'ppl_push',
      'ppl_pull',
      'ppl_legs',
    ]);
  });

  it('builds weekly slots with default or custom times', () => {
    const slots = buildWeeklySlots(3, '17:30', '18:45');
    expect(slots).toHaveLength(3);
    expect(slots.map((s) => s.weekday)).toEqual([1, 3, 5]);
    expect(slots.map((s) => s.templateId)).toEqual(['fb_a', 'fb_b', 'fb_a']);
    expect(slots.every((s) => s.startTime === '17:30')).toBe(true);
    expect(slots.every((s) => s.endTime === '18:45')).toBe(true);
    expect(new Set(slots.map((s) => s.id)).size).toBe(3);

    const defaults = buildWeeklySlots(2);
    expect(defaults[0].startTime).toBe('17:00');
    expect(defaults[0].endTime).toBe('18:00');
  });

  it('alternates 3-day Full Body A/B across odd and even weeks relative to anchor', () => {
    const schedule = makeSchedule({
      sessionsPerWeek: 3,
      abAnchorWeekMonday: '2026-12-21',
    });

    // Week 1 (offset 0): A - B - A
    expect(resolveWorkoutForDate(schedule, '2026-12-21')?.templateId).toBe(
      'fb_a',
    );
    expect(resolveWorkoutForDate(schedule, '2026-12-23')?.templateId).toBe(
      'fb_b',
    );
    expect(resolveWorkoutForDate(schedule, '2026-12-25')?.templateId).toBe(
      'fb_a',
    );
    expect(resolveWorkoutForDate(schedule, '2026-12-22')).toBeNull(); // Tuesday rest day

    // Week 2 (offset 1): B - A - B
    expect(resolveWorkoutForDate(schedule, '2026-12-28')?.templateId).toBe(
      'fb_b',
    );
    expect(resolveWorkoutForDate(schedule, '2026-12-30')?.templateId).toBe(
      'fb_a',
    );
    expect(resolveWorkoutForDate(schedule, '2027-01-01')?.templateId).toBe(
      'fb_b',
    );

    // Week 3 (offset 2): back to A - B - A
    expect(resolveWorkoutForDate(schedule, '2027-01-04')?.templateId).toBe(
      'fb_a',
    );
  });

  it('toggles exam week mode while preserving original slots and past week snapshots', () => {
    const customSlots = buildWeeklySlots(4, '18:00', '19:15');
    customSlots[0] = { ...customSlots[0], startTime: '18:30', endTime: '19:30' };

    const initial = makeSchedule({
      currentPhase: 2,
      sessionsPerWeek: 4,
      defaultStartTime: '18:00',
      defaultEndTime: '19:15',
      weeklySlots: customSlots,
      weeklyTargetsByWeek: {
        '2026-12-21': 4,
      },
    });

    const examOn = toggleExamWeekMode(initial, true, '2026-12-30');
    expect(examOn.examWeekMode).toBe(true);
    expect(examOn.sessionsPerWeek).toBe(4);
    expect(examOn.savedSlotsBeforeExam).toEqual(customSlots);
    expect(examOn.weeklySlots.map((s) => s.weekday)).toEqual([1, 4]);
    expect(examOn.weeklySlots.map((s) => s.templateId)).toEqual([
      'fb_compact_a',
      'fb_compact_b',
    ]);
    expect(examOn.weeklyTargetsByWeek).toEqual({
      '2026-12-21': 4,
      '2026-12-28': 2,
    });

    // Idempotent re-enable does not overwrite savedSlotsBeforeExam
    const examOnAgain = toggleExamWeekMode(examOn, true, '2026-12-30');
    expect(examOnAgain.savedSlotsBeforeExam).toEqual(customSlots);

    const examOff = toggleExamWeekMode(examOn, false, '2026-12-31');
    expect(examOff.examWeekMode).toBe(false);
    expect(examOff.savedSlotsBeforeExam).toBeNull();
    expect(examOff.weeklySlots).toEqual(customSlots);
    expect(examOff.weeklyTargetsByWeek).toEqual({
      '2026-12-21': 4,
      '2026-12-28': 4,
    });
  });

  it('updates sessionsPerWeek and current week target without mutating past weeks', () => {
    const initial = makeSchedule({
      sessionsPerWeek: 3,
      weeklyTargetsByWeek: {
        '2026-12-21': 3,
        '2026-12-28': 2,
      },
    });

    const updated = updateSessionsPerWeek(initial, 4, '2027-01-06');
    expect(updated.sessionsPerWeek).toBe(4);
    expect(updated.weeklySlots.map((s) => s.templateId)).toEqual([
      'upper_a',
      'lower_a',
      'upper_b',
      'lower_b',
    ]);
    expect(updated.weeklyTargetsByWeek).toEqual({
      '2026-12-21': 3,
      '2026-12-28': 2,
      '2027-01-04': 4,
    });

    // While examWeekMode is active, keeps exam slots & target=2 for current week
    const examSchedule = toggleExamWeekMode(updated, true, '2027-01-06');
    const updatedInExam = updateSessionsPerWeek(examSchedule, 5, '2027-01-07');
    expect(updatedInExam.sessionsPerWeek).toBe(5);
    expect(updatedInExam.weeklySlots.map((s) => s.templateId)).toEqual([
      'fb_compact_a',
      'fb_compact_b',
    ]);
    expect(updatedInExam.savedSlotsBeforeExam?.map((s) => s.templateId)).toEqual(
      ['ul5_upper', 'ul5_lower', 'ppl_push', 'ppl_pull', 'ppl_legs'],
    );
    expect(updatedInExam.weeklyTargetsByWeek['2027-01-04']).toBe(2);
  });

  it('prompts phase advances at weeks 5, 17, and 37 unless dismissed or already in phase', () => {
    const startDate = '2026-12-21'; // Week 1

    // Week 4 -> null
    expect(
      getPhaseAdvancePrompt(makeSchedule({ currentPhase: 1 }), startDate, '2027-01-11'),
    ).toBeNull();

    // Week 5 -> Phase 2
    expect(
      getPhaseAdvancePrompt(makeSchedule({ currentPhase: 1 }), startDate, '2027-01-18'),
    ).toEqual({
      suggestedPhase: 2,
      currentWeek: 5,
      label: 'Giai đoạn 2: Xây nền sức mạnh & cơ bắp',
    });

    // Dismissed for Phase 2 -> null
    expect(
      getPhaseAdvancePrompt(
        makeSchedule({ currentPhase: 1, dismissedPhasePromptForPhase: 2 }),
        startDate,
        '2027-01-18',
      ),
    ).toBeNull();

    // Already in Phase 2 -> null at Week 5
    expect(
      getPhaseAdvancePrompt(makeSchedule({ currentPhase: 2 }), startDate, '2027-01-18'),
    ).toBeNull();

    // Week 17 (16 weeks later: 2026-12-21 + 16*7 = 2027-04-12) -> Phase 3
    expect(
      getPhaseAdvancePrompt(
        makeSchedule({ currentPhase: 2, dismissedPhasePromptForPhase: 2 }),
        startDate,
        '2027-04-12',
      ),
    ).toEqual({
      suggestedPhase: 3,
      currentWeek: 17,
      label: 'Giai đoạn 3: Tối ưu tăng cơ (Hypertrophy)',
    });

    // Week 37 (36 weeks later: 2026-12-21 + 36*7 = 2027-08-30) -> Phase 4
    expect(
      getPhaseAdvancePrompt(makeSchedule({ currentPhase: 3 }), startDate, '2027-08-30'),
    ).toEqual({
      suggestedPhase: 4,
      currentWeek: 37,
      label: 'Giai đoạn 4: Hoàn thiện vóc dáng',
    });

    // Already in Phase 4 -> null
    expect(
      getPhaseAdvancePrompt(makeSchedule({ currentPhase: 4 }), startDate, '2027-08-30'),
    ).toBeNull();
  });

  it('suggests deload after >= 6 weeks in Phase 3 and >= 8 weeks in Phases 2 & 4, never in Phase 1', () => {
    // Phase 1: always false even after 10 weeks
    expect(
      shouldSuggestDeload(
        makeSchedule({ currentPhase: 1, abAnchorWeekMonday: '2026-12-21' }),
        '2027-03-15',
      ),
    ).toBe(false);

    // Phase 3: false at 5 weeks, true at >= 6 weeks
    const phase3 = makeSchedule({
      currentPhase: 3,
      abAnchorWeekMonday: '2026-12-21',
      lastDeloadWeekMonday: '2027-01-04',
    });
    expect(shouldSuggestDeload(phase3, '2027-02-08')).toBe(false); // 5 weeks from 2027-01-04
    expect(shouldSuggestDeload(phase3, '2027-02-15')).toBe(true); // 6 weeks from 2027-01-04

    // Phase 2 & 4: false at 7 weeks, true at >= 8 weeks
    const phase2 = makeSchedule({
      currentPhase: 2,
      abAnchorWeekMonday: '2026-12-21',
    });
    expect(shouldSuggestDeload(phase2, '2027-02-08')).toBe(false); // 7 weeks
    expect(shouldSuggestDeload(phase2, '2027-02-15')).toBe(true); // 8 weeks

    const phase4 = makeSchedule({
      currentPhase: 4,
      abAnchorWeekMonday: '2026-12-21',
    });
    expect(shouldSuggestDeload(phase4, '2027-02-08')).toBe(false); // 7 weeks
    expect(shouldSuggestDeload(phase4, '2027-02-15')).toBe(true); // 8 weeks

    // resolveWorkoutForDate mirrors shouldSuggestDeload
    const resolved = resolveWorkoutForDate(phase3, '2027-02-15');
    expect(resolved?.isDeloadSuggested).toBe(true);
  });

  it('keeps past exam week 2/2 counted in weeklyStreak after returning to 3/week or 4/week', () => {
    const startDate = '2026-12-21';
    let schedule = makeSchedule({
      sessionsPerWeek: 3,
      abAnchorWeekMonday: '2026-12-21',
      weeklyTargetsByWeek: { '2026-12-21': 3 },
    });
    // Week 2 (2026-12-28) enabled exam mode (target 2)
    schedule = toggleExamWeekMode(schedule, true, '2026-12-28');
    // Week 3 (2027-01-04) toggled off exam mode, then upgraded to 4/week
    schedule = toggleExamWeekMode(schedule, false, '2027-01-04');
    schedule = updateSessionsPerWeek(schedule, 4, '2027-01-04');

    const workouts: WorkoutRecord[] = [
      // Week 1: 3/3
      makeWorkout('2026-12-21'),
      makeWorkout('2026-12-23'),
      makeWorkout('2026-12-25'),
      // Week 2 (exam week): 2/2
      makeWorkout('2026-12-28', 'fb_compact_a'),
      makeWorkout('2026-12-31', 'fb_compact_b'),
      // Week 3 (current week in progress): 1/4
      makeWorkout('2027-01-04', 'upper_a'),
    ];

    const streaksInProgress = computeStreaks(
      schedule,
      workouts,
      {},
      startDate,
      '2027-01-05',
    );
    expect(streaksInProgress.completedThisWeek).toBe(1);
    expect(streaksInProgress.targetThisWeek).toBe(4);
    expect(streaksInProgress.weeklyStreak).toBe(2);

    // Complete remaining 3 sessions in Week 3 -> weeklyStreak becomes 3
    const streaksComplete = computeStreaks(
      schedule,
      [
        ...workouts,
        makeWorkout('2027-01-05', 'lower_a'),
        makeWorkout('2027-01-07', 'upper_b'),
        makeWorkout('2027-01-08', 'lower_b'),
      ],
      {},
      startDate,
      '2027-01-08',
    );
    expect(streaksComplete.completedThisWeek).toBe(4);
    expect(streaksComplete.weeklyStreak).toBe(3);
  });

  it('exempts a partial first week starting Thursday–Sunday from breaking weeklyStreak', () => {
    const startDate = '2026-12-25'; // Friday (weekday 5)
    const schedule = makeSchedule({
      sessionsPerWeek: 3,
      abAnchorWeekMonday: '2026-12-21',
      weeklyTargetsByWeek: {
        '2026-12-21': 3,
        '2026-12-28': 3,
      },
    });

    // Week 1 (Friday start) has 0 workouts; Week 2 has 3/3
    expect(
      computeStreaks(
        schedule,
        [
          makeWorkout('2026-12-28'),
          makeWorkout('2026-12-30'),
          makeWorkout('2027-01-01'),
        ],
        {},
        startDate,
        '2027-01-02',
      ).weeklyStreak,
    ).toBe(1);

    // Week 1 (Sunday start, weekday === 0) has 1 workout; Week 2 & 3 have 3/3
    expect(
      computeStreaks(
        schedule,
        [
          makeWorkout('2026-12-27'),
          makeWorkout('2026-12-28'),
          makeWorkout('2026-12-30'),
          makeWorkout('2027-01-01'),
          makeWorkout('2027-01-04'),
          makeWorkout('2027-01-06'),
          makeWorkout('2027-01-08'),
        ],
        {},
        '2026-12-27',
        '2027-01-09',
      ).weeklyStreak,
    ).toBe(2);
  });

  it('computes dailyCheckInStreak across consecutive local YYYY-MM-DD dates with workout or nutrition', () => {
    const startDate = '2026-12-21';
    const schedule = makeSchedule();

    const workouts = [
      makeWorkout('2026-12-30'),
      makeWorkout('2027-01-01'),
    ];
    const nutritionLogs: Record<string, NutritionLogEntry[]> = {
      '2026-12-31': [makeNutritionEntry('2026-12-31')],
      '2027-01-02': [makeNutritionEntry('2027-01-02')],
      // Empty array should not count as a check-in
      '2026-12-29': [],
      // Older entry on 2026-12-28 should not be counted across the 12-29 gap
      '2026-12-28': [makeNutritionEntry('2026-12-28')],
    };

    // Today (2027-01-02) has nutrition -> 4 consecutive days (12-30, 12-31, 01-01, 01-02)
    expect(
      computeStreaks(schedule, workouts, nutritionLogs, startDate, '2027-01-02')
        .dailyCheckInStreak,
    ).toBe(4);

    // Today (2027-01-03) has not logged yet -> yesterday (01-02) streak is still 4
    expect(
      computeStreaks(schedule, workouts, nutritionLogs, startDate, '2027-01-03')
        .dailyCheckInStreak,
    ).toBe(4);

    // Two days with nothing (2027-01-03 and 2027-01-04) -> streak resets to 0
    expect(
      computeStreaks(schedule, workouts, nutritionLogs, startDate, '2027-01-04')
        .dailyCheckInStreak,
    ).toBe(0);
  });

  it('backfills un-snapshotted intermediate weeks when upgrading sessionsPerWeek', () => {
    const startDate = '2026-12-21';
    const initial = makeSchedule({
      sessionsPerWeek: 3,
      abAnchorWeekMonday: '2026-12-21',
      weeklyTargetsByWeek: {
        '2026-12-21': 3,
      },
    });

    // Week 2 (2026-12-28) has no settings change; user upgrades to 4/week in Week 3 (2027-01-04)
    const upgraded = updateSessionsPerWeek(initial, 4, '2027-01-04');
    expect(upgraded.weeklyTargetsByWeek).toEqual({
      '2026-12-21': 3,
      '2026-12-28': 3,
      '2027-01-04': 4,
    });

    const workouts: WorkoutRecord[] = [
      // Week 1: 3/3
      makeWorkout('2026-12-21'),
      makeWorkout('2026-12-23'),
      makeWorkout('2026-12-25'),
      // Week 2: 3/3 (before upgrading to 4/week)
      makeWorkout('2026-12-28'),
      makeWorkout('2026-12-30'),
      makeWorkout('2027-01-01'),
    ];

    expect(
      computeStreaks(upgraded, workouts, {}, startDate, '2027-01-05')
        .weeklyStreak,
    ).toBe(2);
  });

  it('backfills un-snapshotted intermediate weeks across multi-week examWeekMode', () => {
    const startDate = '2026-12-21';
    let schedule = makeSchedule({
      sessionsPerWeek: 3,
      abAnchorWeekMonday: '2026-12-21',
      weeklyTargetsByWeek: {
        '2026-12-21': 3,
      },
    });

    // Week 2 (2026-12-28): enable exam mode; Week 3 (2027-01-04): stays in exam mode with no toggle call
    schedule = toggleExamWeekMode(schedule, true, '2026-12-28');
    // Week 4 (2027-01-11): disable exam mode
    schedule = toggleExamWeekMode(schedule, false, '2027-01-11');

    expect(schedule.weeklyTargetsByWeek).toEqual({
      '2026-12-21': 3,
      '2026-12-28': 2,
      '2027-01-04': 2,
      '2027-01-11': 3,
    });

    const workouts: WorkoutRecord[] = [
      // Week 1: 3/3
      makeWorkout('2026-12-21'),
      makeWorkout('2026-12-23'),
      makeWorkout('2026-12-25'),
      // Week 2 (exam): 2/2
      makeWorkout('2026-12-28', 'fb_compact_a'),
      makeWorkout('2026-12-31', 'fb_compact_b'),
      // Week 3 (exam continued): 2/2
      makeWorkout('2027-01-04', 'fb_compact_a'),
      makeWorkout('2027-01-07', 'fb_compact_b'),
    ];

    expect(
      computeStreaks(schedule, workouts, {}, startDate, '2027-01-12')
        .weeklyStreak,
    ).toBe(3);
  });

  it('handles weeklyTargetsByWeek with no keys prior to currentMonday cleanly', () => {
    const emptySnapshots = makeSchedule({
      sessionsPerWeek: 3,
      weeklyTargetsByWeek: {},
    });

    const examOn = toggleExamWeekMode(emptySnapshots, true, '2027-01-06');
    expect(examOn.weeklyTargetsByWeek).toEqual({ '2027-01-04': 2 });

    const examOff = toggleExamWeekMode(examOn, false, '2027-01-06');
    expect(examOff.weeklyTargetsByWeek).toEqual({ '2027-01-04': 3 });

    const futureOnlySnapshots = makeSchedule({
      sessionsPerWeek: 3,
      weeklyTargetsByWeek: { '2027-01-11': 4 },
    });
    const updated = updateSessionsPerWeek(futureOnlySnapshots, 5, '2027-01-06');
    expect(updated.weeklyTargetsByWeek).toEqual({
      '2027-01-04': 5,
      '2027-01-11': 4,
    });
  });

  it('backfills only between the latest prior snapshot and currentMonday when earlier gaps exist', () => {
    const scheduleInExam = makeSchedule({
      sessionsPerWeek: 3,
      examWeekMode: true,
      savedSlotsBeforeExam: buildWeeklySlots(3),
      weeklySlots: buildWeeklySlots(2),
      weeklyTargetsByWeek: {
        '2026-12-07': 3,
        '2026-12-21': 2,
      },
    });

    const examOff = toggleExamWeekMode(scheduleInExam, false, '2026-12-28');
    expect(examOff.weeklyTargetsByWeek).toEqual({
      '2026-12-07': 3,
      '2026-12-21': 2,
      '2026-12-28': 3,
    });
    expect(examOff.weeklyTargetsByWeek['2026-12-14']).toBeUndefined();
  });

  it('pauses busy weeks, excludes them from effective week counter, preserves streaks, and defers phase/deload', () => {
    const startDate = '2026-12-21'; // Mon Week 1
    let schedule = makeSchedule({
      sessionsPerWeek: 3,
      abAnchorWeekMonday: '2026-12-21',
      weeklyTargetsByWeek: {
        '2026-12-21': 3,
        '2026-12-28': 3,
        '2027-01-04': 3,
      },
    });

    // Pause Week 2 (2026-12-28 .. 2027-01-03)
    expect(isWeekPaused(schedule, '2026-12-30')).toBe(false);
    schedule = togglePausedWeek(schedule, '2026-12-30');
    expect(isWeekPaused(schedule, '2026-12-28')).toBe(true);
    expect(schedule.pausedWeekMondays).toEqual(['2026-12-28']);

    // Paused week returns null for scheduled workouts
    expect(resolveWorkoutForDate(schedule, '2026-12-30')).toBeNull();

    // Effective week number on Mon 2027-01-04 is 2 (not 3) because Week 2 was paused
    expect(
      getEffectiveTrainingWeekNumber(
        startDate,
        '2027-01-04',
        schedule.pausedWeekMondays,
      ),
    ).toBe(2);

    // Phase 2 prompt normally fires on Week 5 (2027-01-18), deferred to 2027-01-25 due to 1 paused week
    expect(getPhaseAdvancePrompt(schedule, startDate, '2027-01-18')).toBeNull();
    expect(
      getPhaseAdvancePrompt(schedule, startDate, '2027-01-25')?.suggestedPhase,
    ).toBe(2);

    // Deload in Phase 3 (threshold 6) deferred by 1 paused week
    const p3 = { ...schedule, currentPhase: 3 as const };
    expect(shouldSuggestDeload(p3, '2027-02-01')).toBe(false); // 6 raw - 1 paused = 5
    expect(shouldSuggestDeload(p3, '2027-02-08')).toBe(true); // 7 raw - 1 paused = 6

    // Streak skips paused Week 2 seamlessly
    const workouts = [
      makeWorkout('2026-12-21'),
      makeWorkout('2026-12-23'),
      makeWorkout('2026-12-25'),
      // Week 2 paused -> 0 workouts
      makeWorkout('2027-01-04'),
      makeWorkout('2027-01-06'),
      makeWorkout('2027-01-08'),
    ];
    expect(
      computeStreaks(schedule, workouts, {}, startDate, '2027-01-08')
        .weeklyStreak,
    ).toBe(2);

    // Unpause Week 2 cleanly
    schedule = togglePausedWeek(schedule, '2026-12-28');
    expect(schedule.pausedWeekMondays).toEqual([]);
    expect(resolveWorkoutForDate(schedule, '2026-12-30')).not.toBeNull();
  });
});
