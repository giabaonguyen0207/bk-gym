import { describe, expect, it } from 'vitest';
import {
  FOODS,
  FOODS_BY_ID,
  MEAL_TEMPLATES,
  PORTION_SIZE_MULTIPLIERS,
  RICE_BOWL_FOOD_ID,
} from '../../data/foods';
import type { NutritionLogEntry, UserProfile } from '../../types/domain';
import {
  addDays,
  diffDays,
  diffWeeks,
  getCurrentWeekNumber,
  getIsoWeekMonday,
  getWeekday,
  isValidLocalDateString,
  parseLocalDate,
  toLocalDateString,
} from '../dateUtils';
import {
  calculateMacroTargets,
  composeHomeMeal,
  evaluateDailyNutrition,
  rankOutsideMealTemplates,
  recommendCatchUpFoods,
  recommendSmartBoosters,
  summarizeDailyNutrition,
} from '../nutritionCalculator';

const BASE_PROFILE: UserProfile = {
  birthYear: 2007,
  heightCm: 164,
  startWeightKg: 55,
  currentWeightKg: 55,
  targetWeightKg: 60,
  startDate: '2026-12-21',
  defaultDayMode: 'home_and_out',
  goalMode: 'lean_bulk',
  waterTargetMl: 2500,
  manualMacroOverride: {
    enabled: false,
    calories: 2600,
    proteinG: 120,
    carbsG: 350,
    fatG: 70,
  },
};

describe('dateUtils', () => {
  it('formats local dates without UTC drift', () => {
    expect(toLocalDateString(new Date(2026, 11, 26, 0, 30, 0))).toBe(
      '2026-12-26',
    );
    expect(toLocalDateString(new Date(2026, 0, 5, 23, 59, 59))).toBe(
      '2026-01-05',
    );
  });

  it('parses local date strings and resolves weekdays and ISO week Mondays', () => {
    const parsed = parseLocalDate('2026-12-26');
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(11);
    expect(parsed.getDate()).toBe(26);

    expect(getWeekday('2026-12-21')).toBe(1); // Monday
    expect(getWeekday('2026-12-26')).toBe(6); // Saturday
    expect(getWeekday('2026-12-27')).toBe(0); // Sunday

    expect(getIsoWeekMonday('2026-12-21')).toBe('2026-12-21');
    expect(getIsoWeekMonday('2026-12-26')).toBe('2026-12-21');
    expect(getIsoWeekMonday('2026-12-27')).toBe('2026-12-21');
  });

  it('adds days, diffs days/weeks, and computes current week number', () => {
    expect(addDays('2026-12-26', 6)).toBe('2027-01-01');
    expect(addDays('2026-12-26', -5)).toBe('2026-12-21');

    expect(diffDays('2026-12-21', '2026-12-26')).toBe(5);
    expect(diffDays('2026-12-26', '2026-12-21')).toBe(-5);

    expect(diffWeeks('2026-12-21', '2026-12-21')).toBe(0);
    expect(diffWeeks('2026-12-21', '2027-01-04')).toBe(2);

    expect(getCurrentWeekNumber('2026-12-21', '2026-12-26')).toBe(1);
    expect(getCurrentWeekNumber('2026-12-21', '2026-12-28')).toBe(2);
    expect(getCurrentWeekNumber('2026-12-21', '2026-12-18')).toBe(1);
  });

  it('validates strict YYYY-MM-DD format and rejects rolled-over or malformed dates', () => {
    expect(isValidLocalDateString('2026-12-26')).toBe(true);
    expect(isValidLocalDateString('2024-02-29')).toBe(true);
    expect(isValidLocalDateString('2026-02-30')).toBe(false);
    expect(isValidLocalDateString('2026-02-29')).toBe(false);
    expect(isValidLocalDateString('2026-04-31')).toBe(false);
    expect(isValidLocalDateString('2026-13-01')).toBe(false);
    expect(isValidLocalDateString('2026-12- ')).toBe(false);
    expect(isValidLocalDateString('2026-1-5')).toBe(false);
    expect(isValidLocalDateString('0026-01-01')).toBe(false);
    expect(isValidLocalDateString(null)).toBe(false);

    expect(() => parseLocalDate('2026-02-30')).toThrow();
    expect(() => parseLocalDate('2026-12- ')).toThrow();
    expect(() => parseLocalDate('2026-1-5')).toThrow();
  });
});

describe('nutritionCalculator', () => {
  it('calculates Mifflin-St Jeor macro targets for lean_bulk, sessions, mini_cut, and manual override', () => {
    expect(calculateMacroTargets(BASE_PROFILE, 3, 2026)).toEqual({
      calories: 2480,
      proteinG: 105,
      fatG: 69,
      carbsG: 360,
    });

    const fourSessions = calculateMacroTargets(BASE_PROFILE, 4, 2026);
    expect(fourSessions.calories).toBe(2550);

    const miniCut = calculateMacroTargets(
      { ...BASE_PROFILE, goalMode: 'mini_cut' },
      3,
      2026,
    );
    expect(miniCut.calories).toBe(2480 - 500);

    const overrideTargets = calculateMacroTargets(
      {
        ...BASE_PROFILE,
        manualMacroOverride: {
          enabled: true,
          calories: 2700,
          proteinG: 130,
          carbsG: 340,
          fatG: 80,
        },
      },
      3,
      2026,
    );
    expect(overrideTargets).toEqual({
      calories: 2700,
      proteinG: 130,
      carbsG: 340,
      fatG: 80,
    });
  });

  it('summarizes daily nutrition with multipliers and clean rounding', () => {
    const entries: NutritionLogEntry[] = [
      {
        id: 'e1',
        foodId: 'com_trang',
        name: 'Cơm trắng',
        servingLabel: '1 chén vừa',
        slot: 'lunch',
        context: 'home',
        multiplier: 2,
        calories: 195,
        proteinG: 4,
        carbsG: 43,
        fatG: 0.5,
        loggedAt: '2026-12-26T12:00:00',
      },
      {
        id: 'e2',
        foodId: 'conv_uc_ga_luoc',
        name: 'Ức gà luộc/hấp sẵn',
        servingLabel: '100g chín',
        slot: 'snack',
        context: 'convenient',
        multiplier: 1.4,
        calories: 165,
        proteinG: 31,
        carbsG: 0,
        fatG: 3.6,
        loggedAt: '2026-12-26T16:00:00',
      },
    ];

    // calories: 195*2 + 165*1.4 = 390 + 231 = 621
    // proteinG: 4*2 + 31*1.4 = 8 + 43.4 = 51.4 -> 51
    // carbsG: 43*2 + 0 = 86
    // fatG: 0.5*2 + 3.6*1.4 = 1 + 5.04 = 6.04 -> 6
    expect(summarizeDailyNutrition(entries)).toEqual({
      calories: 621,
      proteinG: 51,
      carbsG: 86,
      fatG: 6,
    });
  });

  it('evaluates daily nutrition across all 4 status states', () => {
    const targets = { calories: 2480, proteinG: 105, carbsG: 360, fatG: 69 };

    const under = evaluateDailyNutrition(
      { calories: 1850, proteinG: 78, carbsG: 260, fatG: 55 },
      targets,
    );
    expect(under.status).toBe('under');
    expect(under.label).toBe('Chưa đủ chất');
    expect(under.deficit.calories).toBe(630);
    expect(under.deficit.proteinG).toBe(27);
    expect(under.surplusCalories).toBe(0);

    const lowProtein = evaluateDailyNutrition(
      { calories: 2900, proteinG: 75, carbsG: 450, fatG: 80 },
      targets,
    );
    expect(lowProtein.status).toBe('low_protein_high_cal');
    expect(lowProtein.label).toBe('Đủ calo nhưng thiếu đạm');
    expect(lowProtein.deficit.proteinG).toBe(30);

    const onTarget = evaluateDailyNutrition(
      { calories: 2480, proteinG: 105, carbsG: 360, fatG: 69 },
      targets,
    );
    expect(onTarget.status).toBe('on_target');
    expect(onTarget.label).toBe('Đủ chất / Đạt mục tiêu');
    expect(onTarget.deficit).toEqual({
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
    });

    const over = evaluateDailyNutrition(
      { calories: 2900, proteinG: 115, carbsG: 410, fatG: 82 },
      targets,
    );
    expect(over.status).toBe('over');
    expect(over.label).toBe('Vượt nhẹ mục tiêu');
    expect(over.surplusCalories).toBe(420);
  });

  it('recommends catch-up foods only when needed, never home foods, and ranks by status', () => {
    const targets = { calories: 2480, proteinG: 105, carbsG: 360, fatG: 69 };

    const onTargetEval = evaluateDailyNutrition(
      { calories: 2480, proteinG: 105, carbsG: 360, fatG: 69 },
      targets,
    );
    expect(recommendCatchUpFoods(FOODS, onTargetEval)).toEqual([]);

    const overEval = evaluateDailyNutrition(
      { calories: 2900, proteinG: 115, carbsG: 410, fatG: 82 },
      targets,
    );
    expect(recommendCatchUpFoods(FOODS, overEval)).toEqual([]);

    const lowProteinEval = evaluateDailyNutrition(
      { calories: 2900, proteinG: 75, carbsG: 450, fatG: 80 },
      targets,
    );
    const lowProteinRecs = recommendCatchUpFoods(FOODS, lowProteinEval, 5);
    expect(lowProteinRecs).toHaveLength(5);
    expect(lowProteinRecs.every((f) => f.context !== 'home')).toBe(true);
    for (let i = 1; i < lowProteinRecs.length; i += 1) {
      const prevRatio =
        lowProteinRecs[i - 1].proteinG / lowProteinRecs[i - 1].calories;
      const currRatio = lowProteinRecs[i].proteinG / lowProteinRecs[i].calories;
      expect(prevRatio).toBeGreaterThanOrEqual(currRatio);
    }

    const underEval = evaluateDailyNutrition(
      { calories: 1850, proteinG: 78, carbsG: 260, fatG: 55 },
      targets,
    );
    const underRecs = recommendCatchUpFoods(FOODS, underEval, 5);
    expect(underRecs).toHaveLength(5);
    expect(underRecs.every((f) => f.context !== 'home')).toBe(true);
    expect(underRecs[0].role).toBe('protein');
  });

  it('recommends smart convenient boosters (smoothies/protein snacks) tailored to exact gap', () => {
    const targets = { calories: 2480, proteinG: 105, carbsG: 360, fatG: 69 };

    const onTargetEval = evaluateDailyNutrition(targets, targets);
    expect(recommendSmartBoosters(FOODS, onTargetEval)).toEqual([]);

    const overEval = evaluateDailyNutrition(
      { calories: 3000, proteinG: 120, carbsG: 420, fatG: 80 },
      targets,
    );
    expect(recommendSmartBoosters(FOODS, overEval)).toEqual([]);

    // Low protein with calories met -> lean convenient boosters only, highest density first
    const lowProteinEval = evaluateDailyNutrition(
      { calories: 2550, proteinG: 60, carbsG: 380, fatG: 70 },
      targets,
    );
    const leanBoosters = recommendSmartBoosters(FOODS, lowProteinEval, {
      limit: 4,
    });
    expect(leanBoosters).toHaveLength(4);
    expect(leanBoosters.every((b) => b.food.context === 'convenient')).toBe(
      true,
    );
    expect(leanBoosters[0].reasonTag).toBe('Bù đạm ít calo');
    expect(
      leanBoosters[0].food.proteinG / leanBoosters[0].food.calories,
    ).toBeGreaterThanOrEqual(
      leanBoosters[1].food.proteinG / leanBoosters[1].food.calories,
    );

    // Large calorie + protein gap -> includes smoothie / protein booster with valid multiplier
    const bigGapEval = evaluateDailyNutrition(
      { calories: 1500, proteinG: 50, carbsG: 200, fatG: 40 },
      targets,
    );
    const balancedBoosters = recommendSmartBoosters(FOODS, bigGapEval, {
      limit: 5,
    });
    expect(balancedBoosters).toHaveLength(5);
    expect(
      balancedBoosters.some((b) => b.food.name.includes('Sinh tố')),
    ).toBe(true);
    expect(
      balancedBoosters.every((b) => b.food.context === 'convenient'),
    ).toBe(true);

    // With includeOutsideMeals: true, outside meals can appear too
    const withOutside = recommendSmartBoosters(FOODS, bigGapEval, {
      limit: 8,
      includeOutsideMeals: true,
    });
    expect(withOutside.some((b) => b.food.context === 'outside')).toBe(true);
  });

  it('ranks outside meal templates by protein when deficit.proteinG > 0', () => {
    const targets = { calories: 2480, proteinG: 105, carbsG: 360, fatG: 69 };
    const underEval = evaluateDailyNutrition(
      { calories: 1850, proteinG: 78, carbsG: 260, fatG: 55 },
      targets,
    );

    const rankedLunch = rankOutsideMealTemplates(
      MEAL_TEMPLATES,
      FOODS_BY_ID,
      'lunch',
      underEval,
    );
    expect(rankedLunch.every((t) => t.slot === 'lunch')).toBe(true);
    const proteinOf = (itemIds: string[]) =>
      itemIds.reduce((sum, id) => sum + (FOODS_BY_ID[id]?.proteinG ?? 0), 0);

    for (let i = 1; i < rankedLunch.length; i += 1) {
      expect(proteinOf(rankedLunch[i - 1].itemIds)).toBeGreaterThanOrEqual(
        proteinOf(rankedLunch[i].itemIds),
      );
    }
  });

  it('ranks outside meal templates by protein density when status is low_protein_high_cal', () => {
    const targets = { calories: 2480, proteinG: 105, carbsG: 360, fatG: 69 };
    const lowProteinHighCal = evaluateDailyNutrition(
      { calories: 2400, proteinG: 60, carbsG: 380, fatG: 70 },
      targets,
    );
    expect(lowProteinHighCal.status).toBe('low_protein_high_cal');

    const rankedLunch = rankOutsideMealTemplates(
      MEAL_TEMPLATES,
      FOODS_BY_ID,
      'lunch',
      lowProteinHighCal,
    );
    // Cơm ức gà áp chảo + 1 chuối (45.3g / 595 kcal ≈ 0.076) must outrank
    // Cơm gà xé thêm thịt + Sữa chua (51g / 705 kcal ≈ 0.072)
    expect(rankedLunch[0].id).toBe('tpl_lunch_com_uc_ga');
    expect(rankedLunch[1].id).toBe('tpl_lunch_com_ga_xe');
  });

  it('composes a home meal from rice bowls, sized savory dish, and soup/veg', () => {
    const rice = FOODS_BY_ID[RICE_BOWL_FOOD_ID];
    const dish = FOODS_BY_ID['home_thit_luoc'];
    const soup = FOODS_BY_ID['home_canh_chua_ca'];

    const entry = composeHomeMeal(
      {
        slot: 'dinner',
        riceBowls: 2,
        dishes: [{ foodId: dish.id, size: 'large' }],
        soupVegId: soup.id,
        loggedAt: '2026-12-26T19:00:00',
      },
      FOODS_BY_ID,
    );

    const mult = PORTION_SIZE_MULTIPLIERS.large;
    expect(entry.isHomeComposed).toBe(true);
    expect(entry.context).toBe('home');
    expect(entry.slot).toBe('dinner');
    expect(entry.multiplier).toBe(1);
    expect(entry.foodId).toBeNull();
    expect(entry.loggedAt).toBe('2026-12-26T19:00:00');
    expect(entry.name.length).toBeGreaterThan(0);
    expect(entry.servingLabel.length).toBeGreaterThan(0);
    expect(entry.calories).toBe(
      Math.round(rice.calories * 2 + dish.calories * mult + soup.calories),
    );
    expect(entry.proteinG).toBe(
      Math.round(rice.proteinG * 2 + dish.proteinG * mult + soup.proteinG),
    );
    expect(entry.carbsG).toBe(
      Math.round(rice.carbsG * 2 + dish.carbsG * mult + soup.carbsG),
    );
    expect(entry.fatG).toBe(
      Math.round(rice.fatG * 2 + dish.fatG * mult + soup.fatG),
    );
  });
});
