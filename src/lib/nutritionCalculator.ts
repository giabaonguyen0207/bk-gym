import {
  PORTION_SIZE_MULTIPLIERS,
  RICE_BOWL_FOOD_ID,
} from '../data/foods';
import type {
  FoodItem,
  GoalMode,
  MealSlotId,
  MealTemplate,
  NutritionLogEntry,
  NutritionStatus,
  PortionSize,
  SessionsPerWeek,
  UserProfile,
} from '../types/domain';

export type MacroTargets = {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

export type DailyTotals = MacroTargets;

export type NutritionEvaluation = {
  status: NutritionStatus;
  label: string;
  calorieRatio: number;
  proteinRatio: number;
  deficit: MacroTargets;
  surplusCalories: number;
};

export type HomeMealInput = {
  slot: MealSlotId;
  riceBowls: number;
  dishes: Array<{ foodId: string; size: PortionSize }>;
  soupVegId?: string | null;
  loggedAt?: string;
};

const ACTIVITY_FACTORS: Record<SessionsPerWeek, number> = {
  2: 1.42,
  3: 1.5,
  4: 1.55,
  5: 1.62,
};

const GOAL_CALORIE_OFFSETS: Record<GoalMode, number> = {
  lean_bulk: 250,
  maintain: 0,
  mini_cut: -250,
};

const STATUS_LABELS: Record<NutritionStatus, string> = {
  under: 'Chưa đủ chất',
  low_protein_high_cal: 'Đủ calo nhưng thiếu đạm',
  on_target: 'Đủ chất / Đạt mục tiêu',
  over: 'Vượt nhẹ mục tiêu',
};

const PORTION_LABELS: Record<PortionSize, string> = {
  small: 'nhỏ',
  medium: 'vừa',
  large: 'lớn',
};

function createEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `home_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function sumTemplateMacros(
  template: MealTemplate,
  foodsById: Record<string, FoodItem>,
): MacroTargets {
  let calories = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;

  for (const id of template.itemIds) {
    const food = foodsById[id];
    if (!food) continue;
    calories += food.calories;
    proteinG += food.proteinG;
    carbsG += food.carbsG;
    fatG += food.fatG;
  }

  return { calories, proteinG, carbsG, fatG };
}

/**
 * Calculates daily macro targets using Mifflin-St Jeor (male) with activity
 * multipliers and goal offsets, or returns manual override targets when enabled.
 */
export function calculateMacroTargets(
  profile: UserProfile,
  activeSessionsPerWeek: SessionsPerWeek,
  currentYear: number = new Date().getFullYear(),
): MacroTargets {
  if (profile.manualMacroOverride.enabled) {
    return {
      calories: profile.manualMacroOverride.calories,
      proteinG: profile.manualMacroOverride.proteinG,
      carbsG: profile.manualMacroOverride.carbsG,
      fatG: profile.manualMacroOverride.fatG,
    };
  }

  const age = Math.max(10, currentYear - profile.birthYear);
  const bmr =
    10 * profile.currentWeightKg + 6.25 * profile.heightCm - 5 * age + 5;
  const tdee = bmr * ACTIVITY_FACTORS[activeSessionsPerWeek];
  const calories =
    Math.round((tdee + GOAL_CALORIE_OFFSETS[profile.goalMode]) / 10) * 10;

  const proteinG = Math.round(1.9 * profile.currentWeightKg);
  const fatG = Math.round((calories * 0.25) / 9);
  const carbsG = Math.max(
    0,
    Math.round((calories - proteinG * 4 - fatG * 9) / 4),
  );

  return { calories, proteinG, carbsG, fatG };
}

/** Sums base macros scaled by each entry's multiplier and rounds totals cleanly. */
export function summarizeDailyNutrition(
  entries: NutritionLogEntry[],
): DailyTotals {
  let calories = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;

  for (const entry of entries) {
    calories += entry.calories * entry.multiplier;
    proteinG += entry.proteinG * entry.multiplier;
    carbsG += entry.carbsG * entry.multiplier;
    fatG += entry.fatG * entry.multiplier;
  }

  return {
    calories: Math.round(calories),
    proteinG: Math.round(proteinG),
    carbsG: Math.round(carbsG),
    fatG: Math.round(fatG),
  };
}

/** Evaluates daily nutrition totals against targets and computes deficit/surplus. */
export function evaluateDailyNutrition(
  totals: DailyTotals,
  targets: MacroTargets,
): NutritionEvaluation {
  const calorieRatio = targets.calories > 0 ? totals.calories / targets.calories : 1;
  const proteinRatio = targets.proteinG > 0 ? totals.proteinG / targets.proteinG : 1;

  let status: NutritionStatus;
  if (calorieRatio < 0.9) {
    status = 'under';
  } else if (proteinRatio < 0.9) {
    status = 'low_protein_high_cal';
  } else if (calorieRatio > 1.12) {
    status = 'over';
  } else {
    status = 'on_target';
  }

  return {
    status,
    label: STATUS_LABELS[status],
    calorieRatio,
    proteinRatio,
    deficit: {
      calories: Math.max(0, Math.round(targets.calories - totals.calories)),
      proteinG: Math.max(0, Math.round(targets.proteinG - totals.proteinG)),
      carbsG: Math.max(0, Math.round(targets.carbsG - totals.carbsG)),
      fatG: Math.max(0, Math.round(targets.fatG - totals.fatG)),
    },
    surplusCalories: Math.max(0, Math.round(totals.calories - targets.calories)),
  };
}

/**
 * Recommends outside/convenient catch-up foods when under calories or protein.
 * Returns [] when on_target or over.
 */
export function recommendCatchUpFoods(
  foods: FoodItem[],
  evaluation: NutritionEvaluation,
  limit: number = 5,
): FoodItem[] {
  if (
    evaluation.status === 'on_target' ||
    evaluation.status === 'over' ||
    limit <= 0
  ) {
    return [];
  }

  const candidates = foods.filter(
    (food) => food.context !== 'home' && food.calories > 0,
  );

  if (evaluation.status === 'low_protein_high_cal') {
    return [...candidates]
      .sort((a, b) => {
        const ratioDiff = b.proteinG / b.calories - a.proteinG / a.calories;
        if (ratioDiff !== 0) return ratioDiff;
        return b.proteinG - a.proteinG;
      })
      .slice(0, limit);
  }

  // status === 'under'
  if (evaluation.deficit.proteinG > 0) {
    return [...candidates]
      .sort((a, b) => {
        const aIsProtein = a.role === 'protein' ? 1 : 0;
        const bIsProtein = b.role === 'protein' ? 1 : 0;
        if (bIsProtein !== aIsProtein) return bIsProtein - aIsProtein;
        if (b.proteinG !== a.proteinG) return b.proteinG - a.proteinG;
        return b.proteinG / b.calories - a.proteinG / a.calories;
      })
      .slice(0, limit);
  }

  const targetCal = evaluation.deficit.calories;
  return [...candidates]
    .sort(
      (a, b) =>
        Math.abs(a.calories - targetCal) - Math.abs(b.calories - targetCal),
    )
    .slice(0, limit);
}

export type BoosterRecommendation = {
  food: FoodItem;
  reasonTag: string;
  recommendedMultiplier: 0.5 | 1 | 1.5;
  boostCalories: number;
  boostProteinG: number;
};

/**
 * Recommends flexible snacks, smoothies, and convenient protein boosters to close daily gaps.
 * Returns [] when on_target or over.
 */
export function recommendSmartBoosters(
  foods: FoodItem[],
  evaluation: NutritionEvaluation,
  options: { limit?: number; includeOutsideMeals?: boolean } = {},
): BoosterRecommendation[] {
  const limit = options.limit ?? 5;
  if (
    evaluation.status === 'on_target' ||
    evaluation.status === 'over' ||
    limit <= 0
  ) {
    return [];
  }

  const allowOutside = Boolean(options.includeOutsideMeals);
  const candidates = foods.filter((food) => {
    if (food.calories <= 0) return false;
    if (food.context === 'home') return false;
    if (!allowOutside && food.context !== 'convenient') return false;
    return true;
  });

  if (candidates.length === 0) {
    return [];
  }

  const isLeanProteinFocus =
    evaluation.status === 'low_protein_high_cal' ||
    (evaluation.deficit.proteinG > 0 && evaluation.deficit.calories <= 260);
  const isBalancedGap =
    evaluation.deficit.calories >= 300 && evaluation.deficit.proteinG >= 15;

  const sorted = [...candidates].sort((a, b) => {
    if (isLeanProteinFocus) {
      const densityDiff = b.proteinG / b.calories - a.proteinG / a.calories;
      if (densityDiff !== 0) return densityDiff;
      return b.proteinG - a.proteinG;
    }

    if (isBalancedGap) {
      const score = (item: FoodItem) => {
        const proteinCov = Math.min(
          1,
          item.proteinG / Math.max(1, evaluation.deficit.proteinG),
        );
        const calCov = Math.min(
          1,
          item.calories / Math.max(1, evaluation.deficit.calories),
        );
        const snackBonus = item.name.toLowerCase().includes('sinh tố')
          ? 0.08
          : 0;
        return proteinCov * 0.6 + calCov * 0.4 + snackBonus;
      };
      const diff = score(b) - score(a);
      if (Math.abs(diff) > 0.001) return diff;
      return b.proteinG - a.proteinG;
    }

    return (
      Math.abs(a.calories - evaluation.deficit.calories) -
      Math.abs(b.calories - evaluation.deficit.calories)
    );
  });

  return sorted.slice(0, limit).map((food) => {
    const lowerName = food.name.toLowerCase();
    let reasonTag: string;
    if (isLeanProteinFocus) {
      reasonTag = 'Bù đạm ít calo';
    } else if (isBalancedGap) {
      if (lowerName.includes('sinh tố')) {
        reasonTag = 'Sinh tố bù nhanh';
      } else if (food.role === 'protein') {
        reasonTag = 'Giàu đạm tăng cơ';
      } else {
        reasonTag = 'Bù calo + đạm';
      }
    } else {
      reasonTag = lowerName.includes('sinh tố')
        ? 'Sinh tố nạp calo'
        : 'Bù năng lượng sạch';
    }

    const recommendedMultiplier: 0.5 | 1 | 1.5 =
      evaluation.deficit.calories > food.calories * 1.4 &&
      evaluation.deficit.proteinG > food.proteinG * 1.4 &&
      food.calories <= 220
        ? 1.5
        : 1;

    return {
      food,
      reasonTag,
      recommendedMultiplier,
      boostCalories: Math.round(food.calories * recommendedMultiplier),
      boostProteinG: Math.round(food.proteinG * recommendedMultiplier),
    };
  });
}

/** Ranks non-home meal templates for a slot based on current nutrition evaluation. */
export function rankOutsideMealTemplates(
  templates: MealTemplate[],
  foodsById: Record<string, FoodItem>,
  slot: MealSlotId,
  evaluation: NutritionEvaluation,
): MealTemplate[] {
  const slotTemplates = templates.filter(
    (tpl) => tpl.slot === slot && tpl.context !== 'home',
  );

  return [...slotTemplates].sort((a, b) => {
    const macrosA = sumTemplateMacros(a, foodsById);
    const macrosB = sumTemplateMacros(b, foodsById);

    if (evaluation.status === 'low_protein_high_cal') {
      const densityA =
        macrosA.calories > 0 ? macrosA.proteinG / macrosA.calories : 0;
      const densityB =
        macrosB.calories > 0 ? macrosB.proteinG / macrosB.calories : 0;
      if (densityB !== densityA) {
        return densityB - densityA;
      }
      return macrosB.proteinG - macrosA.proteinG;
    }

    if (evaluation.deficit.proteinG > 0) {
      if (macrosB.proteinG !== macrosA.proteinG) {
        return macrosB.proteinG - macrosA.proteinG;
      }
      const densityA =
        macrosA.calories > 0 ? macrosA.proteinG / macrosA.calories : 0;
      const densityB =
        macrosB.calories > 0 ? macrosB.proteinG / macrosB.calories : 0;
      return densityB - densityA;
    }

    if (evaluation.deficit.calories > 0) {
      return (
        Math.abs(macrosA.calories - evaluation.deficit.calories) -
        Math.abs(macrosB.calories - evaluation.deficit.calories)
      );
    }

    return macrosA.calories - macrosB.calories;
  });
}

/** Composes a single home-cooked meal log entry from rice bowls, savory dishes, and optional soup/veg. */
export function composeHomeMeal(
  input: HomeMealInput,
  foodsById: Record<string, FoodItem>,
): NutritionLogEntry {
  const riceBowls = Math.max(0, input.riceBowls);
  const nameParts: string[] = [];
  const servingParts: string[] = [];

  let calories = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;

  const riceFood = foodsById[RICE_BOWL_FOOD_ID];
  if (riceBowls > 0 && riceFood) {
    calories += riceFood.calories * riceBowls;
    proteinG += riceFood.proteinG * riceBowls;
    carbsG += riceFood.carbsG * riceBowls;
    fatG += riceFood.fatG * riceBowls;
    nameParts.push(`${riceBowls} chén ${riceFood.name.toLowerCase()}`);
    servingParts.push(`${riceBowls} chén cơm`);
  }

  let dishCount = 0;
  for (const dish of input.dishes) {
    const food = foodsById[dish.foodId];
    if (!food) continue;
    const multiplier = PORTION_SIZE_MULTIPLIERS[dish.size];
    calories += food.calories * multiplier;
    proteinG += food.proteinG * multiplier;
    carbsG += food.carbsG * multiplier;
    fatG += food.fatG * multiplier;
    nameParts.push(`${food.name} (${PORTION_LABELS[dish.size]})`);
    dishCount += 1;
  }

  if (dishCount > 0) {
    servingParts.push(`${dishCount} món mặn`);
  }

  const soupFood = input.soupVegId ? foodsById[input.soupVegId] : undefined;
  if (soupFood) {
    calories += soupFood.calories;
    proteinG += soupFood.proteinG;
    carbsG += soupFood.carbsG;
    fatG += soupFood.fatG;
    nameParts.push(soupFood.name);
    servingParts.push('1 canh/rau');
  }

  return {
    id: createEntryId(),
    foodId: null,
    name: nameParts.length > 0 ? nameParts.join(' + ') : 'Cơm nhà tự ghép',
    servingLabel:
      servingParts.length > 0 ? servingParts.join(', ') : 'Bữa cơm nhà',
    slot: input.slot,
    context: 'home',
    multiplier: 1,
    calories: Math.round(calories),
    proteinG: Math.round(proteinG),
    carbsG: Math.round(carbsG),
    fatG: Math.round(fatG),
    loggedAt: input.loggedAt ?? new Date().toISOString(),
    isHomeComposed: true,
  };
}
