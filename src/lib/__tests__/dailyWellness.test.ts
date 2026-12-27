import { describe, expect, it } from 'vitest';
import { FOODS } from '../../data/foods';
import {
  evaluateEndOfDay,
  isValidTimeHhMm,
  matchesFoodSearch,
  normalizeVietnameseSearch,
  recommendSleepSchedule,
} from '../dailyWellness';
import type { NutritionEvaluation } from '../nutritionCalculator';

const BASE_TARGETS = {
  calories: 2480,
  proteinG: 105,
  carbsG: 360,
  fatG: 69,
};

function makeNutritionEval(
  overrides: Partial<NutritionEvaluation> = {},
): NutritionEvaluation {
  return {
    status: 'on_target',
    label: 'Đủ chất / Đạt mục tiêu',
    calorieRatio: 1,
    proteinRatio: 1,
    deficit: { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 },
    surplusCalories: 0,
    ...overrides,
  };
}

describe('dailyWellness', () => {
  describe('isValidTimeHhMm', () => {
    it('accepts strict 24-hour HH:mm strings and rejects malformed values', () => {
      expect(isValidTimeHhMm('00:00')).toBe(true);
      expect(isValidTimeHhMm('06:30')).toBe(true);
      expect(isValidTimeHhMm('23:59')).toBe(true);

      expect(isValidTimeHhMm('24:00')).toBe(false);
      expect(isValidTimeHhMm('25:10')).toBe(false);
      expect(isValidTimeHhMm('6:30')).toBe(false);
      expect(isValidTimeHhMm('12:60')).toBe(false);
      expect(isValidTimeHhMm('')).toBe(false);
      expect(isValidTimeHhMm(null)).toBe(false);
    });
  });

  describe('recommendSleepSchedule', () => {
    it('defaults to 06:30 wake time with 22:30 ideal, 23:00 latest, 22:00 wind-down, and 14:30 caffeine cutoff', () => {
      const result = recommendSleepSchedule({
        isWorkoutDay: true,
        examWeekMode: false,
      });

      expect(result.wakeTime).toBe('06:30');
      expect(result.targetSleepHours).toBe(8);
      expect(result.minSleepHours).toBe(7.5);
      expect(result.idealBedtime).toBe('22:30');
      expect(result.latestBedtime).toBe('23:00');
      expect(result.windDownTime).toBe('22:00');
      expect(result.caffeineCutoff).toBe('14:30');
      expect(result.advice).toMatch(/Ngày tập gym/i);
      expect(result.lateWorkoutNote).toBeNull();
    });

    it('supports custom wake times, wrap-around midnight, and falls back on invalid wakeTime', () => {
      const early = recommendSleepSchedule({
        wakeTime: '06:00',
        isWorkoutDay: false,
        examWeekMode: false,
      });
      expect(early.idealBedtime).toBe('22:00');
      expect(early.latestBedtime).toBe('22:30');
      expect(early.advice).toMatch(/Hôm nay nghỉ tập/i);

      const late = recommendSleepSchedule({
        wakeTime: '07:30',
        isWorkoutDay: false,
        examWeekMode: false,
      });
      expect(late.idealBedtime).toBe('23:30');
      expect(late.latestBedtime).toBe('00:00');

      const wrapAround = recommendSleepSchedule({
        wakeTime: '01:00',
        isWorkoutDay: false,
        examWeekMode: false,
      });
      expect(wrapAround.idealBedtime).toBe('17:00');
      expect(wrapAround.windDownTime).toBe('16:30');

      const fallback = recommendSleepSchedule({
        wakeTime: '99:99',
        isWorkoutDay: false,
        examWeekMode: false,
      });
      expect(fallback.wakeTime).toBe('06:30');
      expect(fallback.idealBedtime).toBe('22:30');
    });

    it('adapts sleep target and advice during exam week mode', () => {
      const exam = recommendSleepSchedule({
        wakeTime: '06:30',
        isWorkoutDay: true,
        examWeekMode: true,
      });

      expect(exam.targetSleepHours).toBe(7.5);
      expect(exam.minSleepHours).toBe(7);
      expect(exam.idealBedtime).toBe('23:00');
      expect(exam.latestBedtime).toBe('23:30');
      expect(exam.advice).toMatch(/Tuần thi/i);
    });

    it('flags late workouts finishing within 2 hours before or after ideal bedtime', () => {
      const lateBefore = recommendSleepSchedule({
        wakeTime: '06:30',
        isWorkoutDay: true,
        workoutEndTime: '21:00',
        examWeekMode: false,
      });
      expect(lateBefore.lateWorkoutNote).toMatch(/khá sát giờ ngủ/i);

      const lateAfter = recommendSleepSchedule({
        wakeTime: '06:30',
        isWorkoutDay: true,
        workoutEndTime: '23:15',
        examWeekMode: false,
      });
      expect(lateAfter.lateWorkoutNote).toMatch(/khá sát giờ ngủ/i);

      const normal = recommendSleepSchedule({
        wakeTime: '06:30',
        isWorkoutDay: true,
        workoutEndTime: '18:00',
        examWeekMode: false,
      });
      expect(normal.lateWorkoutNote).toBeNull();

      const restDay = recommendSleepSchedule({
        wakeTime: '06:30',
        isWorkoutDay: false,
        workoutEndTime: '21:30',
        examWeekMode: false,
      });
      expect(restDay.lateWorkoutNote).toBeNull();
    });
  });

  describe('evaluateEndOfDay', () => {
    const defaultSleep = recommendSleepSchedule({
      wakeTime: '06:30',
      isWorkoutDay: true,
      examWeekMode: false,
    });

    it('returns 100/100 excellent on a full-pass workout day and rest day', () => {
      const workoutPass = evaluateEndOfDay({
        nutritionEvaluation: makeNutritionEval(),
        totals: { calories: 2480, proteinG: 108, carbsG: 350, fatG: 68 },
        targets: BASE_TARGETS,
        habits: { waterMl: 2750, sleepHours: 8 },
        waterTargetMl: 2750,
        isWorkoutDay: true,
        workoutCompleted: true,
        sleepSchedule: defaultSleep,
      });

      expect(workoutPass.score).toBe(100);
      expect(workoutPass.passedCount).toBe(4);
      expect(workoutPass.grade).toBe('excellent');
      expect(workoutPass.highlights).toHaveLength(4);
      expect(workoutPass.actionItems).toHaveLength(0);

      const restPass = evaluateEndOfDay({
        nutritionEvaluation: makeNutritionEval(),
        totals: { calories: 2450, proteinG: 105, carbsG: 355, fatG: 65 },
        targets: BASE_TARGETS,
        habits: { waterMl: 2500, sleepHours: 7.5 },
        waterTargetMl: 2750,
        isWorkoutDay: false,
        workoutCompleted: false,
        sleepSchedule: defaultSleep,
      });

      expect(restPass.score).toBe(100);
      expect(restPass.grade).toBe('excellent');
      expect(restPass.pillars.find((p) => p.id === 'workout')?.summary).toMatch(
        /Ngày nghỉ hồi phục/i,
      );
    });

    it('scores good grade when calories are met but protein is low and water is partial', () => {
      const result = evaluateEndOfDay({
        nutritionEvaluation: makeNutritionEval({
          status: 'low_protein_high_cal',
          label: 'Đủ calo nhưng thiếu đạm',
          calorieRatio: 1.01,
          proteinRatio: 0.45,
          deficit: { calories: 0, proteinG: 58, carbsG: 0, fatG: 0 },
        }),
        totals: { calories: 2500, proteinG: 47, carbsG: 420, fatG: 70 },
        targets: BASE_TARGETS,
        habits: { waterMl: 1800, sleepHours: 7.5 },
        waterTargetMl: 2750,
        isWorkoutDay: true,
        workoutCompleted: true,
        sleepSchedule: defaultSleep,
      });

      // 20 (nutrition) + 25 (sleep) + 10 (hydration) + 20 (workout) = 75
      expect(result.score).toBe(75);
      expect(result.grade).toBe('good');
      expect(result.passedCount).toBe(2);
      expect(
        result.pillars.find((p) => p.id === 'nutrition')?.actionTip,
      ).toMatch(/58g đạm/);
      expect(
        result.pillars.every(
          (p) =>
            p.summary !== 'Đủ calo nhưng thiếu đạm' &&
            p.summary !== 'Chưa đủ chất',
        ),
      ).toBe(true);
    });

    it('scores fair grade when near nutrition target and partial sleep/water', () => {
      const result = evaluateEndOfDay({
        nutritionEvaluation: makeNutritionEval({
          status: 'under',
          label: 'Chưa đủ chất',
          calorieRatio: 0.8,
          proteinRatio: 0.82,
          deficit: { calories: 496, proteinG: 19, carbsG: 50, fatG: 10 },
        }),
        totals: { calories: 1984, proteinG: 86, carbsG: 300, fatG: 55 },
        targets: BASE_TARGETS,
        habits: { waterMl: 1700, sleepHours: 6.5 },
        waterTargetMl: 2750,
        isWorkoutDay: true,
        workoutCompleted: false,
        sleepSchedule: defaultSleep,
      });

      // 20 (nutrition partial) + 14 (sleep partial) + 10 (hydration partial) + 0 (workout miss) = 44
      expect(result.score).toBe(44);
      expect(result.grade).toBe('fair');
      expect(result.passedCount).toBe(0);
      expect(result.actionItems).toHaveLength(4);
    });

    it('scores needs_attention on under-fed, low-sleep, low-water, missed workout day without bare nutrition labels', () => {
      const result = evaluateEndOfDay({
        nutritionEvaluation: makeNutritionEval({
          status: 'under',
          label: 'Chưa đủ chất',
          calorieRatio: 0,
          proteinRatio: 0,
          deficit: BASE_TARGETS,
        }),
        totals: { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 },
        targets: BASE_TARGETS,
        habits: { waterMl: 500, sleepHours: 5 },
        waterTargetMl: 2750,
        isWorkoutDay: true,
        workoutCompleted: false,
        sleepSchedule: defaultSleep,
      });

      expect(result.score).toBe(0);
      expect(result.grade).toBe('needs_attention');
      expect(result.passedCount).toBe(0);
      expect(result.headline).not.toBe('Chưa đủ chất');
      expect(
        result.pillars.every(
          (p) =>
            p.summary !== 'Chưa đủ chất' &&
            p.summary !== 'Đủ calo nhưng thiếu đạm',
        ),
      ).toBe(true);
    });
  });

  describe('normalizeVietnameseSearch & matchesFoodSearch', () => {
    it('strips Vietnamese diacritics and converts đ/Đ to d', () => {
      expect(normalizeVietnameseSearch('Ức gà luộc/hấp sẵn')).toBe(
        'uc ga luoc/hap san',
      );
      expect(normalizeVietnameseSearch('Đậu hũ non sốt cà')).toBe(
        'dau hu non sot ca',
      );
      expect(normalizeVietnameseSearch('  PHỞ   BÒ  ')).toBe('pho bo');
    });

    it('matches multi-token diacritic-insensitive food queries across name, serving, and muscleNote', () => {
      const ucGa = FOODS.find((f) => f.name === 'Ức gà luộc/hấp sẵn')!;
      const phoBo = FOODS.find((f) => f.name === 'Phở bò tái nạm (thêm thịt)')!;
      const trung = FOODS.find((f) => f.name === 'Trứng gà luộc')!;
      const dauHu = FOODS.find((f) => f.name.includes('Đậu hũ'))!;

      expect(matchesFoodSearch(ucGa, '')).toBe(true);
      expect(matchesFoodSearch(ucGa, 'uc ga')).toBe(true);
      expect(matchesFoodSearch(ucGa, 'ga uc')).toBe(true);
      expect(matchesFoodSearch(phoBo, 'pho bo')).toBe(true);
      expect(matchesFoodSearch(trung, 'trung')).toBe(true);
      expect(matchesFoodSearch(dauHu, 'dau hu')).toBe(true);
      expect(matchesFoodSearch(ucGa, 'pho bo')).toBe(false);
    });
  });
});
