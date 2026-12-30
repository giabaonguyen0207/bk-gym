import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Minus,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useAppState } from '../context/AppStateContext';
import { FOODS, MEAL_TEMPLATES } from '../data/foods';
import { matchesFoodSearch } from '../lib/dailyWellness';
import { addDays, parseLocalDate } from '../lib/dateUtils';
import {
  evaluateDailyNutrition,
  rankOutsideMealTemplates,
  recommendSmartBoosters,
  summarizeDailyNutrition,
  type NutritionEvaluation,
} from '../lib/nutritionCalculator';
import { getFoodVisual } from '../lib/foodVisuals';
import type {
  DayFilterMode,
  FoodContext,
  FoodItem,
  FoodRole,
  MealSlotId,
  MealTemplate,
  NutritionLogEntry,
  NutritionStatus,
} from '../types/domain';
import { BkCrestIcon } from './BkCrestIcon';
import { HomeMealBuilder } from './HomeMealBuilder';

type SlotInputMode = 'outside' | 'home';
type RoleFilter = 'all' | FoodRole;
type ContextFilter = 'all' | FoodContext;

const MEAL_SLOTS: ReadonlyArray<{ id: MealSlotId; label: string }> = [
  { id: 'breakfast', label: 'Sáng' },
  { id: 'lunch', label: 'Trưa' },
  { id: 'snack', label: 'Phụ / Trước tập' },
  { id: 'dinner', label: 'Tối' },
];

const DAY_FILTER_OPTIONS: ReadonlyArray<{
  value: DayFilterMode;
  label: string;
}> = [
  { value: 'home_and_out', label: 'Cơm nhà + Ăn ngoài' },
  { value: 'out_only', label: 'Ăn ngoài cả ngày' },
  { value: 'convenient', label: 'Đồ tiện lợi / Bù nhanh' },
];

const ROLE_FILTER_OPTIONS: ReadonlyArray<{
  value: RoleFilter;
  label: string;
}> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'protein', label: 'Đạm xây cơ' },
  { value: 'carbs', label: 'Tinh bột nạp năng lượng' },
  { value: 'fat_recovery', label: 'Chất béo tốt & Phục hồi' },
];

const CONTEXT_FILTER_OPTIONS: ReadonlyArray<{
  value: ContextFilter;
  label: string;
}> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'outside', label: 'Món ăn ngoài dễ gọi' },
  { value: 'convenient', label: 'Đồ tiện lợi / Bổ sung nhanh' },
  { value: 'home', label: 'Món cơm nhà quen thuộc' },
];

const OUTSIDE_MULTIPLIER_OPTIONS = [0.5, 1, 1.5] as const;

const STATUS_BADGE_CLASSES: Record<NutritionStatus, string> = {
  under:
    'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  low_protein_high_cal:
    'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  on_target:
    'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  over: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
};

const WEEKDAY_SHORT_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

function createUniqueId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildFoodLogEntry(
  food: FoodItem,
  slot: MealSlotId,
  multiplier: number = 1,
  persistFoodId: boolean = true,
): NutritionLogEntry {
  return {
    id: createUniqueId('log'),
    foodId: persistFoodId ? food.id : null,
    name: food.name,
    servingLabel: food.servingLabel,
    slot,
    context: food.context,
    multiplier,
    calories: food.calories,
    proteinG: food.proteinG,
    carbsG: food.carbsG,
    fatG: food.fatG,
    loggedAt: new Date().toISOString(),
  };
}

function getDefaultSlotModes(
  dayMode: DayFilterMode,
): Record<MealSlotId, SlotInputMode> {
  if (dayMode === 'home_and_out') {
    return {
      breakfast: 'outside',
      lunch: 'home',
      snack: 'outside',
      dinner: 'home',
    };
  }
  return {
    breakfast: 'outside',
    lunch: 'outside',
    snack: 'outside',
    dinner: 'outside',
  };
}

function formatVietnameseDateLabel(dateStr: string, todayStr: string): string {
  const date = parseLocalDate(dateStr);
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const formatted = `${dd}/${mm}/${yyyy}`;

  if (dateStr === todayStr) return `Hôm nay • ${formatted}`;
  if (dateStr === addDays(todayStr, -1)) return `Hôm qua • ${formatted}`;
  if (dateStr === addDays(todayStr, 1)) return `Ngày mai • ${formatted}`;
  return `${WEEKDAY_SHORT_VI[date.getDay()]} • ${formatted}`;
}

function formatVerdictDetail(
  evaluation: NutritionEvaluation,
  isToday: boolean,
): string {
  const dayPhrase = isToday ? 'hôm nay' : 'ngày này';
  if (evaluation.status === 'over') {
    return evaluation.surplusCalories > 0
      ? `Vượt +${evaluation.surplusCalories} kcal so với mục tiêu`
      : `Vượt nhẹ mục tiêu ${dayPhrase}`;
  }
  if (evaluation.status === 'on_target') {
    return `Đã đạt cân đối calo & đạm ${dayPhrase}`;
  }

  const missingParts: string[] = [];
  if (evaluation.deficit.calories > 0) {
    missingParts.push(`${evaluation.deficit.calories} kcal`);
  }
  if (evaluation.deficit.proteinG > 0) {
    missingParts.push(`${evaluation.deficit.proteinG}g đạm`);
  }

  if (missingParts.length === 0) {
    return 'Gần chạm ngưỡng mục tiêu';
  }
  return `Còn thiếu ${missingParts.join(' • ')}`;
}

function sumTemplateWithMultiplier(
  template: MealTemplate,
  foodsById: Record<string, FoodItem>,
  multiplier: number,
) {
  let calories = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;

  for (const id of template.itemIds) {
    const food = foodsById[id];
    if (!food) continue;
    calories += food.calories * multiplier;
    proteinG += food.proteinG * multiplier;
    carbsG += food.carbsG * multiplier;
    fatG += food.fatG * multiplier;
  }

  return {
    calories: Math.round(calories),
    proteinG: Math.round(proteinG),
    carbsG: Math.round(carbsG),
    fatG: Math.round(fatG),
  };
}

function StickyMacroMetric({
  label,
  current,
  target,
  unit,
  barColor,
  testId,
}: {
  label: string;
  current: number;
  target: number;
  unit: string;
  barColor: string;
  testId: string;
}) {
  const safeTarget = Math.max(1, target);
  const percent = Math.min(100, Math.round((current / safeTarget) * 100));

  return (
    <div className="card-muted space-y-1 p-2 sm:p-2.5">
      <div className="flex items-baseline justify-between gap-1 text-[11px]">
        <span className="font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
          {label}
        </span>
        <span
          data-testid={testId}
          className="font-display text-xs sm:text-sm font-extrabold tabular-nums text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          {current}/{target} {unit}
        </span>
      </div>
      <div className="h-1.5 sm:h-2 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={target}
          aria-valuenow={current}
          className={`progress-shimmer h-full rounded-full transition-all duration-500 ease-out ${barColor}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

/** Tab 3 ("Ăn uống"): sticky nutrition totals, 4 meal slots, muscle food library, custom food form, and daily log. */
export function NutritionTab() {
  const { state, todayStr, macroTargets, actions } = useAppState();

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [dayFilter, setDayFilter] = useState<DayFilterMode>(
    state.profile.defaultDayMode,
  );
  const [slotModes, setSlotModes] = useState<Record<MealSlotId, SlotInputMode>>(
    () => getDefaultSlotModes(state.profile.defaultDayMode),
  );
  const [slotMultipliers, setSlotMultipliers] = useState<
    Record<MealSlotId, number>
  >({
    breakfast: 1,
    lunch: 1,
    snack: 1,
    dinner: 1,
  });
  const [collapsedSlots, setCollapsedSlots] = useState<
    Record<MealSlotId, boolean>
  >({
    breakfast: false,
    lunch: false,
    snack: false,
    dinner: false,
  });

  // Food library filter & search states
  const [searchQuery, setSearchQuery] = useState('');
  const [onlySelectedFilter, setOnlySelectedFilter] = useState(false);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [contextFilter, setContextFilter] = useState<ContextFilter>(
    state.profile.defaultDayMode === 'convenient' ? 'convenient' : 'all',
  );
  const [libraryTargetSlot, setLibraryTargetSlot] =
    useState<MealSlotId>('snack');
  const [isSelectedTrayOpen, setIsSelectedTrayOpen] = useState(true);
  const [isStickyQuickListOpen, setIsStickyQuickListOpen] = useState(false);
  const [includeOutsideBoosters, setIncludeOutsideBoosters] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const librarySectionRef = useRef<HTMLElement>(null);

  // Custom food form states
  const [customName, setCustomName] = useState('');
  const [customServing, setCustomServing] = useState('1 phần');
  const [customCalories, setCustomCalories] = useState('');
  const [customProtein, setCustomProtein] = useState('');
  const [customCarbs, setCustomCarbs] = useState('');
  const [customFat, setCustomFat] = useState('');
  const [customRole, setCustomRole] = useState<FoodRole>('protein');
  const [customContext, setCustomContext] = useState<FoodContext>('convenient');
  const [customSlot, setCustomSlot] = useState<MealSlotId>('snack');
  const [saveCustomToLibrary, setSaveCustomToLibrary] = useState(true);
  const [customFormError, setCustomFormError] = useState<string | null>(null);

  const allFoods = useMemo(
    () => [...FOODS, ...state.customFoods],
    [state.customFoods],
  );

  const foodsById = useMemo(
    () => Object.fromEntries(allFoods.map((food) => [food.id, food])),
    [allFoods],
  );

  const dayEntries = state.nutritionLogsByDate[selectedDate] ?? [];

  useEffect(() => {
    if (dayEntries.length === 0) {
      setIsStickyQuickListOpen(false);
    }
  }, [dayEntries.length]);

  const totals = useMemo(
    () => summarizeDailyNutrition(dayEntries),
    [dayEntries],
  );
  const evaluation = useMemo(
    () => evaluateDailyNutrition(totals, macroTargets),
    [totals, macroTargets],
  );

  const entriesBySlot = useMemo(() => {
    const grouped: Record<MealSlotId, NutritionLogEntry[]> = {
      breakfast: [],
      lunch: [],
      snack: [],
      dinner: [],
    };
    for (const entry of dayEntries) {
      grouped[entry.slot].push(entry);
    }
    return grouped;
  }, [dayEntries]);

  const entriesByFoodId = useMemo(() => {
    const map = new Map<string, NutritionLogEntry[]>();
    for (const entry of dayEntries) {
      if (!entry.foodId) continue;
      const list = map.get(entry.foodId);
      if (list) {
        list.push(entry);
      } else {
        map.set(entry.foodId, [entry]);
      }
    }
    return map;
  }, [dayEntries]);

  const selectedFoodIdSet = useMemo(
    () => new Set(entriesByFoodId.keys()),
    [entriesByFoodId],
  );

  const filteredLibraryFoods = useMemo(
    () =>
      allFoods.filter((food) => {
        if (roleFilter !== 'all' && food.role !== roleFilter) return false;
        if (contextFilter !== 'all' && food.context !== contextFilter) {
          return false;
        }
        if (onlySelectedFilter && !selectedFoodIdSet.has(food.id)) {
          return false;
        }
        if (!matchesFoodSearch(food, searchQuery)) {
          return false;
        }
        return true;
      }),
    [
      allFoods,
      roleFilter,
      contextFilter,
      onlySelectedFilter,
      selectedFoodIdSet,
      searchQuery,
    ],
  );

  const handleJumpToSearch = () => {
    librarySectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);
  };

  const handleDecrementOrRemove = (entry: NutritionLogEntry) => {
    if (entry.multiplier <= 0.5) {
      actions.removeNutritionEntry(selectedDate, entry.id);
      return;
    }
    actions.updateNutritionMultiplier(
      selectedDate,
      entry.id,
      Math.max(0.5, Number((entry.multiplier - 0.5).toFixed(1))),
    );
  };

  const handleIncrementEntry = (entry: NutritionLogEntry) => {
    actions.updateNutritionMultiplier(
      selectedDate,
      entry.id,
      Math.min(20, Number((entry.multiplier + 0.5).toFixed(1))),
    );
  };

  const handleDayFilterChange = (mode: DayFilterMode) => {
    setDayFilter(mode);
    setSlotModes(getDefaultSlotModes(mode));
    if (mode === 'convenient') {
      setContextFilter('convenient');
    } else if (mode === 'out_only') {
      setContextFilter('outside');
    } else {
      setContextFilter('all');
    }
  };

  const handleLogTemplate = (slot: MealSlotId, template: MealTemplate) => {
    const multiplier = slotMultipliers[slot] ?? 1;
    const entries = template.itemIds
      .map((id) => foodsById[id])
      .filter((food): food is FoodItem => Boolean(food))
      .map((food) => buildFoodLogEntry(food, slot, multiplier, true));
    actions.addNutritionEntries(selectedDate, entries);
  };

  const handleCustomFoodSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = customName.trim();
    if (!trimmedName) {
      setCustomFormError('Vui lòng nhập tên món.');
      return;
    }

    const parseMacroInput = (raw: string): number | null => {
      if (raw.trim() === '') return 0;
      const num = Number(raw);
      if (!Number.isFinite(num) || num < 0 || num > 50000) return null;
      return num;
    };

    const calories = parseMacroInput(customCalories);
    const proteinG = parseMacroInput(customProtein);
    const carbsG = parseMacroInput(customCarbs);
    const fatG = parseMacroInput(customFat);
    if (
      calories === null ||
      proteinG === null ||
      carbsG === null ||
      fatG === null
    ) {
      setCustomFormError(
        'Vui lòng nhập các chỉ số macro hợp lệ (0–50.000).',
      );
      return;
    }
    const servingLabel = customServing.trim() || '1 phần';

    const customFood: FoodItem = {
      id: createUniqueId('custom'),
      name: trimmedName,
      servingLabel,
      role: customRole,
      context: customContext,
      calories,
      proteinG,
      carbsG,
      fatG,
      muscleNote: 'Món tự thêm của bạn để linh hoạt bù macro mỗi ngày.',
      isCustom: true,
    };

    if (saveCustomToLibrary) {
      actions.addCustomFood(customFood);
    }

    actions.addNutritionEntry(
      selectedDate,
      buildFoodLogEntry(customFood, customSlot, 1, saveCustomToLibrary),
    );

    setCustomFormError(null);
    setCustomName('');
    setCustomServing('1 phần');
    setCustomCalories('');
    setCustomProtein('');
    setCustomCarbs('');
    setCustomFat('');
  };

  const isToday = selectedDate === todayStr;

  const smartBoosters = useMemo(
    () =>
      recommendSmartBoosters(allFoods, evaluation, {
        limit: 5,
        includeOutsideMeals: includeOutsideBoosters,
      }),
    [allFoods, evaluation, includeOutsideBoosters],
  );

  return (
    <div className="space-y-5">
      {/* Compact Photographic Nutrition Banner */}
      <header className="card-hero animate-enter">
        <img
          src="./images/nutrition-banner.jpg"
          alt="Ức gà, trứng luộc, sinh tố chuối và sữa chua yến mạch"
          className="hero-kenburns absolute inset-0 h-full w-full object-cover object-center opacity-85"
        />
        <div className="hero-scrim absolute inset-0" aria-hidden={true} />
        <div className="relative flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="glass-pill border-[#38BDF8]/40 bg-[#1488DB]/25 text-sky-100">
                <BkCrestIcon className="h-3.5 w-3.5" />
                Nạp cơ chuẩn
              </span>
              <span className="glass-pill tabular-nums">
                {macroTargets.calories} kcal • {macroTargets.proteinG}g đạm
              </span>
            </div>
            <h1 className="font-display mt-2 text-3xl font-extrabold uppercase leading-none tracking-tight text-white sm:text-4xl">
              Ăn uống
            </h1>
          </div>
          <button
            type="button"
            onClick={handleJumpToSearch}
            className="btn-energy inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs"
          >
            <Search className="h-4 w-4" aria-hidden={true} />
            <span>Tìm món</span>
          </button>
        </div>
      </header>

      {/* Sticky Top Nutrition Summary Header */}
      <section
        aria-label="Tổng dinh dưỡng trong ngày"
        className="sticky top-14 md:top-0 z-20 bg-slate-50/95 dark:bg-[#070B14]/95 backdrop-blur-xl py-1"
      >
        <div className="card-surface relative overflow-hidden bg-white/95 dark:bg-[#111827]/95 backdrop-blur-xl p-3 sm:p-4 space-y-2 sm:space-y-3">
          <div
            className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-orange-500 via-emerald-500 to-sky-500"
            aria-hidden={true}
          />
          {/* Date Switcher & Verdict Row */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Ngày trước"
                onClick={() => setSelectedDate((prev) => addDays(prev, -1))}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-orange-500/40 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden={true} />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(todayStr)}
                data-testid="selected-date-label"
                className="font-display min-h-[44px] cursor-pointer rounded-xl px-2.5 py-1.5 text-base sm:text-lg font-extrabold uppercase tracking-wide text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                {formatVietnameseDateLabel(selectedDate, todayStr)}
              </button>
              <button
                type="button"
                aria-label="Ngày sau"
                onClick={() => setSelectedDate((prev) => addDays(prev, 1))}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-orange-500/40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronRight className="h-5 w-5" aria-hidden={true} />
              </button>
            </div>

            <div
              data-testid="nutrition-verdict-summary"
              className="flex flex-wrap items-center gap-1.5 sm:gap-2"
            >
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 sm:px-3 sm:py-1 text-[11px] sm:text-xs font-bold ${STATUS_BADGE_CLASSES[evaluation.status]}`}
              >
                {evaluation.label}
              </span>
              <span className="hidden sm:inline text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                {formatVerdictDetail(evaluation, isToday)}
              </span>
            </div>
          </div>

          <p className="sm:hidden text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums leading-snug">
            {formatVerdictDetail(evaluation, isToday)}
          </p>

          {/* 4 Macro Progress Bars */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
            <StickyMacroMetric
              label="Calo"
              current={totals.calories}
              target={macroTargets.calories}
              unit="kcal"
              barColor="bg-orange-500"
              testId="sticky-calories"
            />
            <StickyMacroMetric
              label="Đạm"
              current={totals.proteinG}
              target={macroTargets.proteinG}
              unit="g"
              barColor="bg-emerald-500"
              testId="sticky-protein"
            />
            <StickyMacroMetric
              label="Tinh bột"
              current={totals.carbsG}
              target={macroTargets.carbsG}
              unit="g"
              barColor="bg-sky-500"
              testId="sticky-carbs"
            />
            <StickyMacroMetric
              label="Chất béo"
              current={totals.fatG}
              target={macroTargets.fatG}
              unit="g"
              barColor="bg-violet-500"
              testId="sticky-fat"
            />
          </div>

          {/* Live Selected Foods Strip inside Sticky HUD */}
          {dayEntries.length > 0 && (
            <div
              data-testid="sticky-selected-bar"
              className="space-y-2 border-t border-slate-200/80 dark:border-slate-800 pt-2"
            >
              <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                <span className="order-1 shrink-0 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums whitespace-nowrap">
                  Đã chọn {dayEntries.length} món
                </span>
                <button
                  type="button"
                  aria-expanded={isStickyQuickListOpen}
                  onClick={() => setIsStickyQuickListOpen((prev) => !prev)}
                  className="order-2 sm:order-3 min-h-[36px] shrink-0 cursor-pointer rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-orange-500/40 whitespace-nowrap transition-colors"
                >
                  {isStickyQuickListOpen ? 'Đóng' : 'Chỉnh nhanh'}
                </button>
                <div className="order-3 sm:order-2 flex w-full sm:w-auto sm:min-w-0 sm:flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {dayEntries.map((entry) => (
                    <span
                      key={entry.id}
                      className="animate-pop shrink-0 whitespace-nowrap rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 tabular-nums"
                    >
                      {entry.name} • {entry.multiplier}x
                    </span>
                  ))}
                </div>
              </div>

              {isStickyQuickListOpen && (
                <ul className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                  {dayEntries.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-2.5 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {entry.name}
                        </p>
                        <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {entry.multiplier}x •{' '}
                          {Math.round(entry.calories * entry.multiplier)} kcal • P{' '}
                          {Math.round(entry.proteinG * entry.multiplier)}g
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Bớt nhanh ${entry.name}`}
                          onClick={() => handleDecrementOrRemove(entry)}
                          className="flex h-9 min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          −
                        </button>
                        <button
                          type="button"
                          aria-label={`Thêm nhanh ${entry.name}`}
                          onClick={() => handleIncrementEntry(entry)}
                          className="flex h-9 min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          aria-label={`Bỏ nhanh ${entry.name}`}
                          onClick={() =>
                            actions.removeNutritionEntry(selectedDate, entry.id)
                          }
                          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden={true} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Live Selected Foods Tray (Moved directly below sticky HUD) */}
      <section
        data-testid="grouped-meal-log"
        className="card-surface p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              {isToday ? 'Món đã chọn hôm nay' : 'Món đã chọn ngày này'}
            </h2>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              Tổng {dayEntries.length} món đã ghi
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleJumpToSearch}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-orange-500/40 bg-orange-500/10 px-3 py-2 text-xs font-bold text-orange-700 dark:text-orange-300 hover:bg-orange-500/20 transition-colors"
            >
              <Search className="h-3.5 w-3.5" aria-hidden={true} />
              <span>Tìm món nhanh</span>
            </button>
            {dayEntries.length > 0 && (
              <button
                type="button"
                aria-expanded={isSelectedTrayOpen}
                onClick={() => setIsSelectedTrayOpen((prev) => !prev)}
                className="min-h-[44px] cursor-pointer rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                {isSelectedTrayOpen ? 'Thu gọn' : 'Mở rộng'}
              </button>
            )}
          </div>
        </div>

        {dayEntries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/30 px-4 py-3 text-xs font-medium text-slate-600 dark:text-slate-400">
            Chưa chọn món nào — chọn ở gợi ý bên dưới hoặc tìm nhanh trong thư
            viện thực phẩm.
          </div>
        ) : (
          isSelectedTrayOpen && (
            <div className="space-y-3">
              {MEAL_SLOTS.filter(
                (slotInfo) => entriesBySlot[slotInfo.id].length > 0,
              ).map((slotInfo) => {
                const entries = entriesBySlot[slotInfo.id];
                const slotTotals = summarizeDailyNutrition(entries);

                return (
                  <div
                    key={slotInfo.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {slotInfo.label}
                      </h3>
                      <span className="text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                        {slotTotals.calories} kcal • Đạm {slotTotals.proteinG}g
                      </span>
                    </div>

                    <ul className="space-y-2">
                      {entries.map((entry) => {
                        const scaledCal = Math.round(
                          entry.calories * entry.multiplier,
                        );
                        const scaledPro = Math.round(
                          entry.proteinG * entry.multiplier,
                        );
                        const scaledCarb = Math.round(
                          entry.carbsG * entry.multiplier,
                        );
                        const scaledFat = Math.round(
                          entry.fatG * entry.multiplier,
                        );
                        const canDecrease = entry.multiplier > 0.5;

                        return (
                          <li
                            key={entry.id}
                            className="animate-pop flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {entry.name}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {entry.servingLabel} •{' '}
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                  {entry.multiplier}x
                                </span>
                              </p>
                              <p className="text-xs font-medium tabular-nums text-slate-700 dark:text-slate-300">
                                {scaledCal} kcal • P {scaledPro}g • C{' '}
                                {scaledCarb}g • F {scaledFat}g
                              </p>
                            </div>

                            <div className="flex shrink-0 items-center justify-end sm:justify-start gap-1.5">
                              <button
                                type="button"
                                disabled={!canDecrease}
                                aria-label={`Giảm khẩu phần ${entry.name}`}
                                onClick={() =>
                                  actions.updateNutritionMultiplier(
                                    selectedDate,
                                    entry.id,
                                    Math.max(
                                      0.5,
                                      Number(
                                        (entry.multiplier - 0.5).toFixed(1),
                                      ),
                                    ),
                                  )
                                }
                                className="flex h-11 min-w-[44px] items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                              >
                                <Minus
                                  className="h-3.5 w-3.5 mr-0.5"
                                  aria-hidden={true}
                                />
                                0.5
                              </button>
                              <button
                                type="button"
                                aria-label={`Tăng khẩu phần ${entry.name}`}
                                onClick={() =>
                                  actions.updateNutritionMultiplier(
                                    selectedDate,
                                    entry.id,
                                    Number(
                                      (entry.multiplier + 0.5).toFixed(1),
                                    ),
                                  )
                                }
                                className="flex h-11 min-w-[44px] items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                              >
                                <Plus
                                  className="h-3.5 w-3.5 mr-0.5"
                                  aria-hidden={true}
                                />
                                0.5
                              </button>
                              <button
                                type="button"
                                aria-label={`Xóa ${entry.name}`}
                                onClick={() =>
                                  actions.removeNutritionEntry(
                                    selectedDate,
                                    entry.id,
                                  )
                                }
                                className="flex h-11 w-11 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 transition-colors"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden={true} />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          )
        )}
      </section>

      {/* Smart Snack/Booster Catch-Up Shelf */}
      {smartBoosters.length > 0 && (
        <section
          data-testid="nutrition-smart-boosters"
          className="card-surface animate-enter stagger-1 border-orange-500/30 p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-400">
                <Sparkles className="h-4.5 w-4.5" aria-hidden={true} />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-extrabold uppercase leading-none tracking-wide text-slate-900 dark:text-white">
                  Gợi ý bù phần thiếu
                </h2>
                <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                  {evaluation.deficit.calories > 0
                    ? `Thiếu ${evaluation.deficit.calories} kcal • ${evaluation.deficit.proteinG}g đạm`
                    : `Thiếu ${evaluation.deficit.proteinG}g đạm`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#0B1222] p-0.5">
              <button
                type="button"
                aria-pressed={!includeOutsideBoosters}
                onClick={() => setIncludeOutsideBoosters(false)}
                className={`min-h-[36px] cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  !includeOutsideBoosters
                    ? 'bg-orange-500 text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Món phụ &amp; Sinh tố
              </button>
              <button
                type="button"
                aria-pressed={includeOutsideBoosters}
                onClick={() => setIncludeOutsideBoosters(true)}
                className={`min-h-[36px] cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  includeOutsideBoosters
                    ? 'bg-orange-500 text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Cả món chính
              </button>
            </div>
          </div>

          <div className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory pb-1 sm:grid sm:grid-cols-2 lg:grid-cols-3 sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {smartBoosters.map((rec) => {
              const visual = getFoodVisual(rec.food);
              const Icon = visual.Icon;
              return (
                <article
                  key={rec.food.id}
                  className="card-muted card-interactive snap-start shrink-0 w-[236px] sm:w-auto flex flex-col justify-between gap-2.5 p-3.5 hover:border-orange-500/45"
                >
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${visual.boxClassName}`}
                      aria-hidden={true}
                    >
                      <Icon className="h-5 w-5" aria-hidden={true} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${visual.pillClassName}`}
                      >
                        {rec.reasonTag}
                      </span>
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                        {rec.food.name}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {rec.recommendedMultiplier}x • {rec.food.servingLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-200/80 dark:border-slate-800 pt-2">
                    <span className="text-[11px] font-bold tabular-nums text-slate-800 dark:text-slate-200">
                      <span className="text-orange-600 dark:text-orange-400">
                        +{rec.boostCalories}
                      </span>{' '}
                      kcal •{' '}
                      <span className="text-emerald-700 dark:text-emerald-400">
                        +{rec.boostProteinG}g P
                      </span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Bù nhanh ${rec.food.name}`}
                      onClick={() => {
                        setIsSelectedTrayOpen(true);
                        actions.addNutritionEntry(
                          selectedDate,
                          buildFoodLogEntry(
                            rec.food,
                            'snack',
                            rec.recommendedMultiplier,
                            true,
                          ),
                        );
                      }}
                      className="btn-success inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px]"
                    >
                      <span>+ Bù ngay</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Day Style Filter */}
      <section className="card-surface p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
            Kiểu ăn trong ngày
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Chạm để đổi gợi ý nhanh cho các bữa
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {DAY_FILTER_OPTIONS.map((option) => {
            const active = dayFilter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => handleDayFilterChange(option.value)}
                className={`min-h-[44px] cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-bold transition-all duration-150 ${
                  active
                    ? 'border-orange-500 bg-orange-500/15 text-orange-700 dark:text-orange-300 shadow-xs'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-200 hover:border-orange-500/40 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 4 Meal Slot Cards */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
            Ghi bữa ăn &amp; Gợi ý theo thiếu hụt
          </h2>
          <button
            type="button"
            onClick={handleJumpToSearch}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-orange-600 dark:text-orange-400 hover:bg-orange-500/10 transition-colors"
          >
            <Search className="h-3.5 w-3.5" aria-hidden={true} />
            <span>Tìm nhanh món lẻ</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {MEAL_SLOTS.map((slotInfo) => {
            const mode = slotModes[slotInfo.id];
            const multiplier = slotMultipliers[slotInfo.id] ?? 1;
            const isCollapsed = collapsedSlots[slotInfo.id];
            const slotLoggedEntries = entriesBySlot[slotInfo.id];
            const slotTotals = summarizeDailyNutrition(slotLoggedEntries);
            const rankedTemplates = rankOutsideMealTemplates(
              MEAL_TEMPLATES,
              foodsById,
              slotInfo.id,
              evaluation,
            );

            return (
              <div
                key={slotInfo.id}
                data-testid={`meal-card-${slotInfo.id}`}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-4"
              >
                {/* Meal Card Header */}
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {slotInfo.label}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {slotLoggedEntries.length > 0
                        ? `Đã ghi ${slotLoggedEntries.length} món • ${slotTotals.calories} kcal • ${slotTotals.proteinG}g đạm`
                        : 'Chưa ghi món nào'}
                    </p>
                  </div>

                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    aria-label={`${isCollapsed ? 'Mở' : 'Thu gọn'} bữa ${slotInfo.label}`}
                    onClick={() =>
                      setCollapsedSlots((prev) => ({
                        ...prev,
                        [slotInfo.id]: !prev[slotInfo.id],
                      }))
                    }
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    {isCollapsed ? (
                      <ChevronDown className="h-5 w-5" />
                    ) : (
                      <ChevronUp className="h-5 w-5" />
                    )}
                  </button>
                </div>

                {!isCollapsed && (
                  <>
                    {/* Mode Switcher */}
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-[#0D1424] p-1 border border-slate-200/70 dark:border-slate-800/80">
                      <button
                        type="button"
                        aria-pressed={mode === 'outside'}
                        onClick={() =>
                          setSlotModes((prev) => ({
                            ...prev,
                            [slotInfo.id]: 'outside',
                          }))
                        }
                        className={`min-h-[44px] cursor-pointer rounded-lg px-3 py-2 text-xs font-bold transition-all duration-150 ${
                          mode === 'outside'
                            ? 'bg-orange-500 text-slate-950 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Ăn ngoài (Gợi ý)
                      </button>
                      <button
                        type="button"
                        aria-pressed={mode === 'home'}
                        onClick={() =>
                          setSlotModes((prev) => ({
                            ...prev,
                            [slotInfo.id]: 'home',
                          }))
                        }
                        className={`min-h-[44px] cursor-pointer rounded-lg px-3 py-2 text-xs font-bold transition-all duration-150 ${
                          mode === 'home'
                            ? 'bg-orange-500 text-slate-950 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Cơm nhà (Ghi nhanh)
                      </button>
                    </div>

                    {mode === 'home' ? (
                      <HomeMealBuilder
                        slot={slotInfo.id}
                        foods={allFoods}
                        onLog={(entry) =>
                          actions.addNutritionEntry(selectedDate, entry)
                        }
                      />
                    ) : (
                      <div className="space-y-3">
                        {/* Portion multiplier chips */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                            Khẩu phần ăn ngoài:
                          </span>
                          <div className="flex items-center gap-1.5">
                            {OUTSIDE_MULTIPLIER_OPTIONS.map((mult) => {
                              const active = multiplier === mult;
                              return (
                                <button
                                  key={mult}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() =>
                                    setSlotMultipliers((prev) => ({
                                      ...prev,
                                      [slotInfo.id]: mult,
                                    }))
                                  }
                                  className={`min-h-[44px] min-w-[52px] rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                                    active
                                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {mult}x
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Ranked Templates */}
                        <div className="space-y-2.5">
                          {rankedTemplates.map((tpl, index) => {
                            const scaled = sumTemplateWithMultiplier(
                              tpl,
                              foodsById,
                              multiplier,
                            );
                            const componentNames = tpl.itemIds
                              .map((id) => foodsById[id]?.name)
                              .filter(Boolean)
                              .join(' + ');
                            const loggedSlotFoodIds = new Set(
                              slotLoggedEntries
                                .map((e) => e.foodId)
                                .filter((id): id is string => Boolean(id)),
                            );
                            const isTemplateAdded =
                              tpl.itemIds.length > 0 &&
                              tpl.itemIds.every((id) =>
                                loggedSlotFoodIds.has(id),
                              );

                            return (
                              <div
                                key={tpl.id}
                                className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
                                  isTemplateAdded
                                    ? 'border-emerald-500/50 bg-emerald-500/[0.06] dark:bg-emerald-500/10'
                                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {index === 0 && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                          <Sparkles
                                            className="h-3 w-3"
                                            aria-hidden={true}
                                          />
                                          Ưu tiên
                                        </span>
                                      )}
                                      <span className="rounded-full bg-slate-200/80 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                        {tpl.context === 'convenient'
                                          ? 'Đồ tiện lợi'
                                          : 'Ăn ngoài'}
                                      </span>
                                      {isTemplateAdded && (
                                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                          Đã thêm vào bữa
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                      {tpl.title}
                                    </p>
                                    {componentNames && (
                                      <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Gồm: {componentNames}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                                    {scaled.calories} kcal • P {scaled.proteinG}g •
                                    C {scaled.carbsG}g • F {scaled.fatG}g
                                  </span>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleLogTemplate(slotInfo.id, tpl)
                                    }
                                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
                                  >
                                    <Utensils className="h-3.5 w-3.5" />
                                    <span>Đã ăn bữa này</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Muscle-building Food Library */}
      <section
        ref={librarySectionRef}
        data-testid="food-library-section"
        className="card-surface scroll-mt-48 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Thư viện thực phẩm
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="library-target-slot"
              className="text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Thêm vào bữa:
            </label>
            <select
              id="library-target-slot"
              value={libraryTargetSlot}
              onChange={(e) =>
                setLibraryTargetSlot(e.target.value as MealSlotId)
              }
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
            >
              {MEAL_SLOTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Fast Vietnamese Diacritic-Insensitive Search Bar */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden={true}
            />
            <input
              ref={searchInputRef}
              type="search"
              aria-label="Tìm kiếm món ăn"
              placeholder="Tìm nhanh món ăn (vd: ức gà, trứng, phở, cơm tấm)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-11 py-2.5 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-orange-500 focus:outline-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
            />
            {searchQuery.trim().length > 0 && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <X className="h-4 w-4" aria-hidden={true} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
              Hiển thị {filteredLibraryFoods.length}/{allFoods.length} món
            </span>
            <button
              type="button"
              aria-pressed={onlySelectedFilter}
              onClick={() => setOnlySelectedFilter((prev) => !prev)}
              className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold tabular-nums transition-colors ${
                onlySelectedFilter
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {isToday
                ? `Đã chọn hôm nay (${selectedFoodIdSet.size})`
                : `Đã chọn ngày này (${selectedFoodIdSet.size})`}
            </button>
          </div>
        </div>

        {/* Role & Context Filters */}
        <div className="space-y-3">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Vai trò
            </p>
            <div className="flex flex-wrap gap-2">
              {ROLE_FILTER_OPTIONS.map((opt) => {
                const active = roleFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRoleFilter(opt.value)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Ngữ cảnh
            </p>
            <div className="flex flex-wrap gap-2">
              {CONTEXT_FILTER_OPTIONS.map((opt) => {
                const active = contextFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setContextFilter(opt.value)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Food Cards */}
        {filteredLibraryFoods.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-sm text-slate-500 dark:text-slate-400">
            Không có món nào khớp bộ lọc hiện tại.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredLibraryFoods.map((food) => {
              const matchedEntries = entriesByFoodId.get(food.id) ?? [];
              const primaryEntry =
                matchedEntries.find((e) => e.slot === libraryTargetSlot) ??
                matchedEntries[matchedEntries.length - 1];
              const totalQty = Number(
                matchedEntries
                  .reduce((sum, e) => sum + e.multiplier, 0)
                  .toFixed(1),
              );
              const visual = getFoodVisual(food);
              const VisualIcon = visual.Icon;

              return (
                <div
                  key={food.id}
                  data-selected={primaryEntry ? 'true' : 'false'}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${
                    primaryEntry
                      ? 'border-emerald-500/60 bg-emerald-500/[0.06] dark:bg-emerald-500/10'
                      : 'card-muted hover:border-[#1488DB]/45 dark:hover:border-orange-500/40'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${visual.boxClassName}`}
                      aria-hidden={true}
                    >
                      <VisualIcon className="h-5 w-5" aria-hidden={true} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                          {food.name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1">
                          {primaryEntry && (
                            <span
                              key={totalQty}
                              className="animate-pop rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums"
                            >
                              Đã chọn • {totalQty}x
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              food.role === 'protein'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : food.role === 'carbs'
                                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                  : 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                            }`}
                          >
                            {food.role === 'protein'
                              ? 'Đạm xây cơ'
                              : food.role === 'carbs'
                                ? 'Tinh bột'
                                : 'Béo & Phục hồi'}
                          </span>
                          {food.isCustom && (
                            <span className="rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-orange-700 dark:text-orange-300">
                              Riêng tôi
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {food.servingLabel}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                        {food.muscleNote}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                    <span className="text-xs font-bold tabular-nums text-slate-800 dark:text-slate-200">
                      <span className="text-orange-600 dark:text-orange-400">
                        {food.calories} kcal
                      </span>{' '}
                      •{' '}
                      <span className="text-emerald-700 dark:text-emerald-400">
                        P {food.proteinG}g
                      </span>{' '}
                      • C {food.carbsG}g • F {food.fatG}g
                    </span>

                    {primaryEntry ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Bớt 0.5 phần ${food.name}`}
                          onClick={() => handleDecrementOrRemove(primaryEntry)}
                          className="flex h-11 min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          −0.5
                        </button>
                        <span className="min-w-[38px] text-center text-xs font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                          {totalQty}x
                        </span>
                        <button
                          type="button"
                          aria-label={`Thêm 0.5 phần ${food.name}`}
                          onClick={() => handleIncrementEntry(primaryEntry)}
                          className="flex h-11 min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                        >
                          +0.5
                        </button>
                        <button
                          type="button"
                          aria-label={`Bỏ chọn ${food.name}`}
                          onClick={() =>
                            actions.removeNutritionEntry(
                              selectedDate,
                              primaryEntry.id,
                            )
                          }
                          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden={true} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setIsSelectedTrayOpen(true);
                          actions.addNutritionEntry(
                            selectedDate,
                            buildFoodLogEntry(food, libraryTargetSlot, 1, true),
                          );
                        }}
                        className="btn-energy inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3.5 py-2 text-xs"
                      >
                        <span>
                          {isToday
                            ? '+ Thêm vào hôm nay'
                            : '+ Thêm vào ngày này'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Custom Food Form */}
      <section className="card-surface p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
            Thêm món tùy chỉnh
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Nhập nhanh món ăn ngoài hoặc đồ tự pha để tính đủ macro trong ngày
          </p>
        </div>

        <form
          data-testid="custom-food-form"
          onSubmit={handleCustomFoodSubmit}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="custom-food-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Tên món
              </label>
              <input
                id="custom-food-name"
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="VD: Sinh tố chuối whey"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="custom-food-serving"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Khẩu phần
              </label>
              <input
                id="custom-food-serving"
                type="text"
                value={customServing}
                onChange={(e) => setCustomServing(e.target.value)}
                placeholder="1 phần / 1 hộp"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="custom-food-cal"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Calo (kcal)
              </label>
              <input
                id="custom-food-cal"
                type="number"
                min={0}
                step="any"
                value={customCalories}
                onChange={(e) => setCustomCalories(e.target.value)}
                placeholder="350"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="custom-food-protein"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Đạm (g)
              </label>
              <input
                id="custom-food-protein"
                type="number"
                min={0}
                step="any"
                value={customProtein}
                onChange={(e) => setCustomProtein(e.target.value)}
                placeholder="25"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="custom-food-carbs"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Tinh bột (g)
              </label>
              <input
                id="custom-food-carbs"
                type="number"
                min={0}
                step="any"
                value={customCarbs}
                onChange={(e) => setCustomCarbs(e.target.value)}
                placeholder="40"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="custom-food-fat"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Chất béo (g)
              </label>
              <input
                id="custom-food-fat"
                type="number"
                min={0}
                step="any"
                value={customFat}
                onChange={(e) => setCustomFat(e.target.value)}
                placeholder="10"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="custom-food-role"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Vai trò chính
              </label>
              <select
                id="custom-food-role"
                value={customRole}
                onChange={(e) => setCustomRole(e.target.value as FoodRole)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
              >
                <option value="protein">Đạm xây cơ</option>
                <option value="carbs">Tinh bột nạp năng lượng</option>
                <option value="fat_recovery">Chất béo tốt &amp; Phục hồi</option>
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="custom-food-context"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Ngữ cảnh
              </label>
              <select
                id="custom-food-context"
                value={customContext}
                onChange={(e) => setCustomContext(e.target.value as FoodContext)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
              >
                <option value="convenient">Đồ tiện lợi / Bổ sung nhanh</option>
                <option value="outside">Món ăn ngoài dễ gọi</option>
                <option value="home">Món cơm nhà quen thuộc</option>
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="custom-food-slot"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Ghi vào bữa
              </label>
              <select
                id="custom-food-slot"
                value={customSlot}
                onChange={(e) => setCustomSlot(e.target.value as MealSlotId)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
              >
                {MEAL_SLOTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={saveCustomToLibrary}
              onChange={(e) => setSaveCustomToLibrary(e.target.checked)}
              className="h-5 w-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Lưu vào Món của riêng tôi</span>
          </label>

          {customFormError && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {customFormError}
            </p>
          )}

          <button
            type="submit"
            className="btn-energy flex w-full sm:w-auto min-h-[46px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm"
          >
            <Plus className="h-4 w-4" aria-hidden={true} />
            <span>Thêm món tùy chỉnh</span>
          </button>
        </form>
      </section>
    </div>
  );
}
