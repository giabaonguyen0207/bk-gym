import { describe, expect, it } from 'vitest';
import {
  EXERCISES,
  EXERCISES_BY_ID,
  PHASE_DEFINITIONS,
  WORKOUT_TEMPLATES,
} from '../exercises';
import {
  FOODS,
  FOODS_BY_ID,
  MEAL_TEMPLATES,
  PORTION_SIZE_MULTIPLIERS,
  RICE_BOWL_FOOD_ID,
} from '../foods';

describe('seed data integrity', () => {
  it('contains valid bilingual exercises and alternative references', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(20);
    for (const ex of EXERCISES) {
      expect(ex.nameVi.length).toBeGreaterThan(0);
      expect(ex.nameEn.length).toBeGreaterThan(0);
      for (const altId of ex.alternativeIds) {
        expect(EXERCISES_BY_ID[altId]).toBeDefined();
      }
    }
    for (const tpl of WORKOUT_TEMPLATES) {
      expect(tpl.exercises.length).toBeGreaterThanOrEqual(4);
      for (const item of tpl.exercises) {
        expect(EXERCISES_BY_ID[item.exerciseId]).toBeDefined();
      }
    }
    expect(Object.keys(PHASE_DEFINITIONS)).toEqual(['1', '2', '3', '4']);
  });

  it('contains balanced Vietnamese foods and valid meal templates', () => {
    expect(FOODS_BY_ID[RICE_BOWL_FOOD_ID]).toBeDefined();
    expect(PORTION_SIZE_MULTIPLIERS).toEqual({
      small: 0.7,
      medium: 1.0,
      large: 1.4,
    });
    const home = FOODS.filter((f) => f.context === 'home');
    const outside = FOODS.filter((f) => f.context === 'outside');
    const convenient = FOODS.filter((f) => f.context === 'convenient');
    expect(home.length).toBeGreaterThanOrEqual(12);
    expect(home.length).toBeLessThanOrEqual(16);
    expect(outside.length).toBeGreaterThanOrEqual(18);
    expect(outside.length).toBeLessThanOrEqual(22);
    expect(convenient.length).toBeGreaterThanOrEqual(10);
    for (const meal of MEAL_TEMPLATES) {
      expect(meal.itemIds.length).toBeGreaterThan(0);
      for (const id of meal.itemIds) {
        expect(FOODS_BY_ID[id]).toBeDefined();
      }
    }
    for (const slot of ['breakfast', 'lunch', 'snack', 'dinner']) {
      expect(
        MEAL_TEMPLATES.filter((m) => m.slot === slot).length,
      ).toBeGreaterThanOrEqual(2);
    }
  });
});
