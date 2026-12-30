import { describe, expect, it } from 'vitest';
import type { NutritionLogEntry, WorkoutRecord } from '../../types/domain';
import { createInitialState } from '../storage';
import { evaluateWeeklyReview } from '../weeklyReview';

const TARGETS = {
  calories: 2480,
  proteinG: 105,
  carbsG: 360,
  fatG: 69,
};

function makeWorkout(
  id: string,
  date: string,
  totalVolumeKg = 2400,
): WorkoutRecord {
  return {
    id,
    date,
    templateId: 'fb_a',
    title: 'Full Body A',
    durationMinutes: 50,
    totalVolumeKg,
    exercises: [],
    completedAt: `${date}T18:00:00.000Z`,
  };
}

function makeNutrition(
  id: string,
  calories: number,
  proteinG: number,
): NutritionLogEntry {
  return {
    id,
    foodId: null,
    name: 'Tổng ngày',
    servingLabel: '1 ngày',
    slot: 'lunch',
    context: 'outside',
    multiplier: 1,
    calories,
    proteinG,
    carbsG: 320,
    fatG: 65,
    loggedAt: '2026-12-21T12:00:00.000Z',
  };
}

describe('weeklyReview', () => {
  it('returns no_data and score 0 for an empty week', () => {
    const state = createInitialState('2026-12-21');
    const report = evaluateWeeklyReview({
      state,
      macroTargets: TARGETS,
      weekMondayStr: '2026-12-21',
      todayStr: '2026-12-27',
    });

    expect(report.hasData).toBe(false);
    expect(report.grade).toBe('no_data');
    expect(report.score).toBe(0);
    expect(report.dateRangeLabel).toBe('21/12 – 27/12');
    expect(report.days).toHaveLength(7);
    expect(report.strengths).toHaveLength(0);
    expect(report.weaknesses).toHaveLength(0);
    expect(report.nextWeekAdvice).toHaveLength(0);
  });

  it('scores an excellent full week with numeric evidence and progressive overload advice', () => {
    const state = createInitialState('2026-12-21');
    state.workoutHistory = [
      makeWorkout('w1', '2026-12-21', 2500),
      makeWorkout('w2', '2026-12-23', 2600),
      makeWorkout('w3', '2026-12-25', 2700),
    ];
    for (const date of [
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
    ]) {
      state.nutritionLogsByDate[date] = [makeNutrition(`n_${date}`, 2490, 108)];
      state.dailyHabitsByDate[date] = { waterMl: 2750, sleepHours: 8 };
    }
    state.weightLogs = [
      { date: '2026-12-21', weightKg: 55.0 },
      { date: '2026-12-27', weightKg: 55.3 },
    ];

    const report = evaluateWeeklyReview({
      state,
      macroTargets: TARGETS,
      weekMondayStr: '2026-12-21',
      todayStr: '2026-12-27',
    });

    expect(report.hasData).toBe(true);
    expect(report.grade).toBe('excellent');
    expect(report.score).toBeGreaterThanOrEqual(95);
    expect(report.metrics.workoutsCompleted).toBe(3);
    expect(report.metrics.totalVolumeKg).toBe(7800);
    expect(report.metrics.avgCalories).toBe(2490);
    expect(report.metrics.avgProteinG).toBe(108);
    expect(report.metrics.avgSleepHours).toBe(8);
    expect(report.metrics.weightDeltaKg).toBe(0.3);
    expect(report.weaknesses).toHaveLength(0);
    expect(report.strengths.length).toBeGreaterThanOrEqual(4);
    expect(report.nextWeekAdvice[0].title).toMatch(/Progressive Overload/i);
  });

  it('identifies concrete weaknesses and evidence-backed next-week advice on a weak week', () => {
    const state = createInitialState('2026-12-21');
    state.workoutHistory = [makeWorkout('w1', '2026-12-21', 1500)];
    state.nutritionLogsByDate['2026-12-21'] = [makeNutrition('n1', 1800, 55)];
    state.nutritionLogsByDate['2026-12-22'] = [makeNutrition('n2', 1900, 65)];
    state.nutritionLogsByDate['2026-12-23'] = [makeNutrition('n3', 2000, 60)];
    state.dailyHabitsByDate['2026-12-21'] = { waterMl: 1000, sleepHours: 5.5 };
    state.dailyHabitsByDate['2026-12-22'] = { waterMl: 1200, sleepHours: 5 };
    state.dailyHabitsByDate['2026-12-23'] = { waterMl: 1100, sleepHours: 6.5 };

    const report = evaluateWeeklyReview({
      state,
      macroTargets: TARGETS,
      weekMondayStr: '2026-12-21',
      todayStr: '2026-12-27',
    });

    expect(report.hasData).toBe(true);
    expect(report.score).toBeLessThan(65);
    expect(report.metrics.workoutsCompleted).toBe(1);
    expect(report.metrics.avgCalories).toBe(1900);
    expect(report.metrics.avgProteinG).toBe(60);
    expect(report.metrics.avgSleepHours).toBe(5.7);
    expect(report.metrics.shortSleepDays).toBe(2);

    expect(
      report.weaknesses.some((w) => w.evidence.includes('1/3')),
    ).toBe(true);
    expect(
      report.weaknesses.some((w) => w.evidence.includes('60/105g')),
    ).toBe(true);
    expect(
      report.nextWeekAdvice.some((a) => a.evidence.includes('1900/2480 kcal')),
    ).toBe(true);
    expect(
      report.nextWeekAdvice.some((a) => a.evidence.includes('5.7 giờ')),
    ).toBe(true);
  });

  it('uses historical weeklyTargetsByWeek snapshot when evaluating a past week', () => {
    const state = createInitialState('2026-12-21');
    state.schedule.sessionsPerWeek = 5;
    state.schedule.weeklyTargetsByWeek = {
      '2026-12-14': 2,
      '2026-12-21': 5,
    };
    state.workoutHistory = [
      makeWorkout('wp1', '2026-12-15', 2000),
      makeWorkout('wp2', '2026-12-18', 2100),
    ];

    const pastReport = evaluateWeeklyReview({
      state,
      macroTargets: TARGETS,
      weekMondayStr: '2026-12-14',
      todayStr: '2026-12-27',
    });

    expect(pastReport.isCurrentWeek).toBe(false);
    expect(pastReport.metrics.workoutTarget).toBe(2);
    expect(pastReport.metrics.workoutsCompleted).toBe(2);
    expect(
      pastReport.strengths.some((s) => s.evidence.includes('2/2 buổi')),
    ).toBe(true);
  });

  it('marks paused weeks cleanly without weaknesses or score penalty', () => {
    const state = createInitialState('2026-12-21');
    state.schedule.pausedWeekMondays = ['2026-12-21'];

    const report = evaluateWeeklyReview({
      state,
      macroTargets: TARGETS,
      weekMondayStr: '2026-12-21',
      todayStr: '2026-12-27',
    });

    expect(report.isPaused).toBe(true);
    expect(report.grade).toBe('paused');
    expect(report.score).toBe(0);
    expect(report.weaknesses).toHaveLength(0);
    expect(report.headline).toMatch(/Tuần tạm hoãn/i);
  });
});
