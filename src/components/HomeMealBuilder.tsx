import { Check, Plus, Soup, Utensils } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PORTION_SIZE_MULTIPLIERS, RICE_BOWL_FOOD_ID } from '../data/foods';
import { composeHomeMeal } from '../lib/nutritionCalculator';
import type {
  FoodItem,
  MealSlotId,
  NutritionLogEntry,
  PortionSize,
} from '../types/domain';

type SelectedDish = {
  foodId: string;
  size: PortionSize;
};

const RICE_BOWL_OPTIONS = [1, 1.5, 2, 2.5] as const;

const PORTION_OPTIONS: ReadonlyArray<{
  value: PortionSize;
  label: string;
}> = [
  { value: 'small', label: `Ít (${PORTION_SIZE_MULTIPLIERS.small}x)` },
  { value: 'medium', label: `Vừa (${PORTION_SIZE_MULTIPLIERS.medium.toFixed(1)}x)` },
  { value: 'large', label: `Nhiều (${PORTION_SIZE_MULTIPLIERS.large}x)` },
];

/** 3-tap family home-meal builder: rice bowls, 1–2 savory dishes with portion sizes, and optional soup/veg. */
export function HomeMealBuilder({
  slot,
  foods,
  onLog,
}: {
  slot: MealSlotId;
  foods: FoodItem[];
  onLog: (entry: NutritionLogEntry) => void;
}) {
  const [riceBowls, setRiceBowls] = useState<number>(1.5);
  const [dishes, setDishes] = useState<SelectedDish[]>([]);
  const [soupVegId, setSoupVegId] = useState<string | null>(null);

  const foodsById = useMemo(
    () => Object.fromEntries(foods.map((food) => [food.id, food])),
    [foods],
  );

  const savoryDishes = useMemo(
    () =>
      foods.filter(
        (food) =>
          food.context === 'home' &&
          (food.homeCategory === 'savory' ||
            (!food.homeCategory && food.id !== RICE_BOWL_FOOD_ID)),
      ),
    [foods],
  );

  const soupVegItems = useMemo(
    () =>
      foods.filter(
        (food) => food.context === 'home' && food.homeCategory === 'soup_veg',
      ),
    [foods],
  );

  const preview = useMemo(
    () =>
      composeHomeMeal(
        {
          slot,
          riceBowls,
          dishes,
          soupVegId,
        },
        foodsById,
      ),
    [slot, riceBowls, dishes, soupVegId, foodsById],
  );

  const handleToggleDish = (foodId: string) => {
    setDishes((prev) => {
      const exists = prev.some((d) => d.foodId === foodId);
      if (exists) {
        return prev.filter((d) => d.foodId !== foodId);
      }
      if (prev.length >= 2) {
        return [prev[1], { foodId, size: 'medium' }];
      }
      return [...prev, { foodId, size: 'medium' }];
    });
  };

  const handleSetDishSize = (foodId: string, size: PortionSize) => {
    setDishes((prev) =>
      prev.map((d) => (d.foodId === foodId ? { ...d, size } : d)),
    );
  };

  const handleLogMeal = () => {
    const entry = composeHomeMeal(
      {
        slot,
        riceBowls,
        dishes,
        soupVegId,
      },
      foodsById,
    );
    onLog(entry);
    setDishes([]);
    setSoupVegId(null);
  };

  return (
    <div className="space-y-4">
      {/* Step 1: Rice Bowls */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          1. Chọn lượng cơm trắng
        </p>
        <div className="grid grid-cols-4 gap-2">
          {RICE_BOWL_OPTIONS.map((bowls) => {
            const active = riceBowls === bowls;
            return (
              <button
                key={bowls}
                type="button"
                aria-pressed={active}
                onClick={() => setRiceBowls(bowls)}
                className={`min-h-[44px] rounded-xl border px-2 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {bowls} chén
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: 1–2 Savory Home Dishes */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            2. Chọn 1–2 món mặn ({dishes.length}/2)
          </p>
          {dishes.length >= 2 && (
            <span className="text-[11px] text-amber-600 dark:text-amber-400">
              Chọn thêm sẽ thay món cũ nhất
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {savoryDishes.map((dish) => {
            const selected = dishes.find((d) => d.foodId === dish.id);
            return (
              <button
                key={dish.id}
                type="button"
                aria-pressed={Boolean(selected)}
                onClick={() => handleToggleDish(dish.id)}
                className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                  selected
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-semibold truncate">{dish.name}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {dish.calories} kcal • {dish.proteinG}g đạm
                  </p>
                </div>
                {selected ? (
                  <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Plus className="h-4 w-4 shrink-0 text-slate-400" />
                )}
              </button>
            );
          })}
        </div>

        {dishes.length > 0 && (
          <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-3">
            {dishes.map((selected) => {
              const food = foodsById[selected.foodId];
              if (!food) return null;
              return (
                <div key={selected.foodId} className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    Khẩu phần: <span className="font-semibold">{food.name}</span>
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {PORTION_OPTIONS.map((option) => {
                      const isSizeActive = selected.size === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={isSizeActive}
                          onClick={() =>
                            handleSetDishSize(selected.foodId, option.value)
                          }
                          className={`min-h-[44px] rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                            isSizeActive
                              ? 'border-emerald-500 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 3: Optional Soup / Veggie */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          3. Canh / Rau ăn kèm (tuỳ chọn)
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={soupVegId === null}
            onClick={() => setSoupVegId(null)}
            className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
              soupVegId === null
                ? 'border-slate-400 dark:border-slate-500 bg-slate-200/70 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
            }`}
          >
            Không canh/rau
          </button>
          {soupVegItems.map((item) => {
            const active = soupVegId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setSoupVegId((prev) => (prev === item.id ? null : item.id))
                }
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Soup className="h-3.5 w-3.5 shrink-0" />
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Macro Preview & Submit */}
      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-emerald-800 dark:text-emerald-300">
            Ước tính bữa cơm nhà
          </span>
          <span className="font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {preview.calories} kcal • Đạm {preview.proteinG}g • Tinh bột{' '}
            {preview.carbsG}g • Béo {preview.fatG}g
          </span>
        </div>
        <button
          type="button"
          onClick={handleLogMeal}
          className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors"
        >
          <Utensils className="h-4 w-4" />
          <span>Ghi bữa cơm nhà</span>
        </button>
      </div>
    </div>
  );
}
