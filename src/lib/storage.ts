import {
  SCHEMA_VERSION,
  STORAGE_KEY,
  type AppState,
  type DayFilterMode,
  type FoodContext,
  type FoodRole,
  type GoalMode,
  type MealSlotId,
  type PhaseNumber,
  type SessionsPerWeek,
  type UserProfile,
  type WeightLog,
} from '../types/domain';
import {
  DEFAULT_TARGET_WAKE_TIME,
  isValidTimeHhMm,
} from './dailyWellness';
import {
  getIsoWeekMonday,
  isValidLocalDateString,
  toLocalDateString,
} from './dateUtils';
import { buildWeeklySlots } from './scheduleEngine';

const VALID_DAY_MODES = new Set<DayFilterMode>([
  'home_and_out',
  'out_only',
  'convenient',
]);
const VALID_GOAL_MODES = new Set<GoalMode>([
  'lean_bulk',
  'maintain',
  'mini_cut',
]);
const VALID_PHASES = new Set<PhaseNumber>([1, 2, 3, 4]);
const VALID_SESSIONS = new Set<SessionsPerWeek>([2, 3, 4, 5]);
const VALID_MEAL_SLOTS = new Set<MealSlotId>([
  'breakfast',
  'lunch',
  'snack',
  'dinner',
]);
const VALID_FOOD_CONTEXTS = new Set<FoodContext>([
  'home',
  'outside',
  'convenient',
]);
const VALID_FOOD_ROLES = new Set<FoodRole>([
  'protein',
  'carbs',
  'fat_recovery',
]);

function resolveStorage(explicitStorage?: Storage): Storage | null {
  if (explicitStorage) {
    return explicitStorage;
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNumberInRange(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return isFiniteNumber(value) && value >= min && value <= max;
}

function isPositiveNumberInRange(
  value: unknown,
  max: number,
): value is number {
  return isFiniteNumber(value) && value > 0 && value <= max;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isValidCompletedSet(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  return (
    Number.isInteger(value.setNumber) &&
    (value.setNumber as number) >= 1 &&
    isFiniteNumber(value.weightKg) &&
    value.weightKg >= 0 &&
    isFiniteNumber(value.reps) &&
    value.reps >= 0 &&
    typeof value.done === 'boolean'
  );
}

function isValidWorkoutExercise(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  return (
    isNonEmptyString(value.exerciseId) &&
    typeof value.exerciseName === 'string' &&
    Array.isArray(value.sets) &&
    value.sets.every(isValidCompletedSet)
  );
}

function isValidWeeklySlot(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  return (
    isNonEmptyString(value.id) &&
    Number.isInteger(value.weekday) &&
    (value.weekday as number) >= 0 &&
    (value.weekday as number) <= 6 &&
    isNonEmptyString(value.templateId) &&
    typeof value.startTime === 'string' &&
    typeof value.endTime === 'string'
  );
}

function isValidProfile(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  if (
    !isNumberInRange(value.birthYear, 1900, 2100) ||
    !isPositiveNumberInRange(value.heightCm, 300) ||
    !isPositiveNumberInRange(value.startWeightKg, 300) ||
    !isPositiveNumberInRange(value.currentWeightKg, 300) ||
    !isPositiveNumberInRange(value.targetWeightKg, 300) ||
    !isPositiveNumberInRange(value.waterTargetMl, 15000) ||
    !isValidLocalDateString(value.startDate)
  ) {
    return false;
  }
  if (!VALID_DAY_MODES.has(value.defaultDayMode as DayFilterMode)) {
    return false;
  }
  if (!VALID_GOAL_MODES.has(value.goalMode as GoalMode)) {
    return false;
  }
  if (
    value.targetWakeTime !== undefined &&
    !isValidTimeHhMm(value.targetWakeTime)
  ) {
    return false;
  }
  const override = value.manualMacroOverride;
  if (!isPlainObject(override)) return false;
  return (
    typeof override.enabled === 'boolean' &&
    isNumberInRange(override.calories, 500, 10000) &&
    isNumberInRange(override.proteinG, 0, 1000) &&
    isNumberInRange(override.carbsG, 0, 1500) &&
    isNumberInRange(override.fatG, 0, 1000)
  );
}

function isValidSchedule(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  if (!VALID_PHASES.has(value.currentPhase as PhaseNumber)) return false;
  if (
    value.dismissedPhasePromptForPhase !== null &&
    !VALID_PHASES.has(value.dismissedPhasePromptForPhase as PhaseNumber)
  ) {
    return false;
  }
  if (typeof value.examWeekMode !== 'boolean') return false;
  if (!VALID_SESSIONS.has(value.sessionsPerWeek as SessionsPerWeek)) {
    return false;
  }
  if (
    typeof value.defaultStartTime !== 'string' ||
    typeof value.defaultEndTime !== 'string' ||
    !isValidLocalDateString(value.abAnchorWeekMonday)
  ) {
    return false;
  }
  if (
    value.lastDeloadWeekMonday !== null &&
    !isValidLocalDateString(value.lastDeloadWeekMonday)
  ) {
    return false;
  }
  if (
    value.pausedWeekMondays !== undefined &&
    (!Array.isArray(value.pausedWeekMondays) ||
      !value.pausedWeekMondays.every(isValidLocalDateString))
  ) {
    return false;
  }
  if (
    !Array.isArray(value.weeklySlots) ||
    !value.weeklySlots.every(isValidWeeklySlot)
  ) {
    return false;
  }
  if (
    value.savedSlotsBeforeExam !== null &&
    (!Array.isArray(value.savedSlotsBeforeExam) ||
      !value.savedSlotsBeforeExam.every(isValidWeeklySlot))
  ) {
    return false;
  }
  if (!isPlainObject(value.weeklyTargetsByWeek)) return false;
  return Object.entries(value.weeklyTargetsByWeek).every(
    ([dateKey, target]) =>
      isValidLocalDateString(dateKey) &&
      Number.isInteger(target) &&
      (target as number) >= 1 &&
      (target as number) <= 7,
  );
}

function isValidWorkoutRecord(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  return (
    isNonEmptyString(value.id) &&
    isValidLocalDateString(value.date) &&
    isNonEmptyString(value.templateId) &&
    typeof value.title === 'string' &&
    isFiniteNumber(value.durationMinutes) &&
    value.durationMinutes >= 0 &&
    isFiniteNumber(value.totalVolumeKg) &&
    value.totalVolumeKg >= 0 &&
    Array.isArray(value.exercises) &&
    value.exercises.every(isValidWorkoutExercise) &&
    typeof value.completedAt === 'string'
  );
}

function isValidNutritionEntry(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  return (
    isNonEmptyString(value.id) &&
    (value.foodId === null || typeof value.foodId === 'string') &&
    typeof value.name === 'string' &&
    typeof value.servingLabel === 'string' &&
    VALID_MEAL_SLOTS.has(value.slot as MealSlotId) &&
    VALID_FOOD_CONTEXTS.has(value.context as FoodContext) &&
    isPositiveNumberInRange(value.multiplier, 20) &&
    isNumberInRange(value.calories, 0, 50000) &&
    isNumberInRange(value.proteinG, 0, 50000) &&
    isNumberInRange(value.carbsG, 0, 50000) &&
    isNumberInRange(value.fatG, 0, 50000) &&
    typeof value.loggedAt === 'string'
  );
}

function isValidFoodItem(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  return (
    isNonEmptyString(value.id) &&
    typeof value.name === 'string' &&
    typeof value.servingLabel === 'string' &&
    VALID_FOOD_ROLES.has(value.role as FoodRole) &&
    VALID_FOOD_CONTEXTS.has(value.context as FoodContext) &&
    isNumberInRange(value.calories, 0, 50000) &&
    isNumberInRange(value.proteinG, 0, 50000) &&
    isNumberInRange(value.carbsG, 0, 50000) &&
    isNumberInRange(value.fatG, 0, 50000) &&
    typeof value.muscleNote === 'string'
  );
}

function isValidWeightLog(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  return (
    isValidLocalDateString(value.date) &&
    isPositiveNumberInRange(value.weightKg, 300)
  );
}

function isValidDailyHabits(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  return (
    isFiniteNumber(value.waterMl) &&
    value.waterMl >= 0 &&
    (value.sleepHours === null || isNumberInRange(value.sleepHours, 0, 24)) &&
    (value.bedtimeLogged === undefined ||
      value.bedtimeLogged === null ||
      isValidTimeHhMm(value.bedtimeLogged)) &&
    (value.dayReviewDone === undefined ||
      typeof value.dayReviewDone === 'boolean')
  );
}

function isValidUiPreferences(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  return (
    (value.theme === 'dark' || value.theme === 'light') &&
    typeof value.browserNotificationsEnabled === 'boolean' &&
    Array.isArray(value.reminderLeadMinutes) &&
    value.reminderLeadMinutes.length === 2 &&
    value.reminderLeadMinutes.every(isFiniteNumber)
  );
}

/** Creates a fresh default AppState seeded for a Vietnamese BK student starting on todayStr. */
export function createInitialState(
  todayStr: string = toLocalDateString(new Date()),
): AppState {
  const currentMonday = getIsoWeekMonday(todayStr);

  return {
    schemaVersion: SCHEMA_VERSION,
    profile: {
      birthYear: 2007,
      heightCm: 164,
      startWeightKg: 55,
      currentWeightKg: 55,
      targetWeightKg: 63,
      startDate: todayStr,
      defaultDayMode: 'home_and_out',
      goalMode: 'lean_bulk',
      waterTargetMl: 2750,
      targetWakeTime: DEFAULT_TARGET_WAKE_TIME,
      manualMacroOverride: {
        enabled: false,
        calories: 2480,
        proteinG: 105,
        carbsG: 360,
        fatG: 69,
      },
    },
    schedule: {
      currentPhase: 1,
      dismissedPhasePromptForPhase: null,
      examWeekMode: false,
      sessionsPerWeek: 3,
      defaultStartTime: '17:00',
      defaultEndTime: '18:00',
      weeklySlots: buildWeeklySlots(3, '17:00', '18:00'),
      savedSlotsBeforeExam: null,
      abAnchorWeekMonday: currentMonday,
      lastDeloadWeekMonday: null,
      weeklyTargetsByWeek: {
        [currentMonday]: 3,
      },
    },
    workoutHistory: [],
    nutritionLogsByDate: {},
    customFoods: [],
    weightLogs: [],
    dailyHabitsByDate: {},
    uiPreferences: {
      theme: 'dark',
      browserNotificationsEnabled: false,
      reminderLeadMinutes: [30, 10],
    },
  };
}

/** Parses and validates a JSON backup string against SCHEMA_VERSION and AppState structure. */
export function validateAndParseBackup(
  rawJson: string,
): { ok: true; state: AppState } | { ok: false; error: string } {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return { ok: false, error: 'Tệp sao lưu trống hoặc không hợp lệ.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Không thể đọc JSON sao lưu (sai cú pháp).' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Dữ liệu sao lưu phải là một đối tượng JSON.' };
  }

  if (parsed.schemaVersion !== SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Phiên bản dữ liệu không được hỗ trợ (nhận ${String(parsed.schemaVersion)}, cần ${SCHEMA_VERSION}).`,
    };
  }

  if (!isValidProfile(parsed.profile)) {
    return { ok: false, error: 'Thiếu hoặc sai định dạng thông tin profile.' };
  }

  if (!isValidSchedule(parsed.schedule)) {
    return { ok: false, error: 'Thiếu hoặc sai định dạng lịch tập schedule.' };
  }

  if (
    !Array.isArray(parsed.workoutHistory) ||
    !parsed.workoutHistory.every(isValidWorkoutRecord)
  ) {
    return {
      ok: false,
      error: 'Thiếu hoặc sai định dạng lịch sử tập workoutHistory.',
    };
  }

  if (
    !isPlainObject(parsed.nutritionLogsByDate) ||
    !Object.entries(parsed.nutritionLogsByDate).every(
      ([dateKey, entries]) =>
        isValidLocalDateString(dateKey) &&
        Array.isArray(entries) &&
        entries.every(isValidNutritionEntry),
    )
  ) {
    return {
      ok: false,
      error: 'Thiếu hoặc sai định dạng nhật ký ăn nutritionLogsByDate.',
    };
  }

  if (
    !Array.isArray(parsed.customFoods) ||
    !parsed.customFoods.every(isValidFoodItem)
  ) {
    return {
      ok: false,
      error: 'Thiếu hoặc sai định dạng danh sách món tùy chỉnh customFoods.',
    };
  }

  if (
    !Array.isArray(parsed.weightLogs) ||
    !parsed.weightLogs.every(isValidWeightLog)
  ) {
    return {
      ok: false,
      error: 'Thiếu hoặc sai định dạng nhật ký cân nặng weightLogs.',
    };
  }

  if (
    !isPlainObject(parsed.dailyHabitsByDate) ||
    !Object.entries(parsed.dailyHabitsByDate).every(
      ([dateKey, habits]) =>
        isValidLocalDateString(dateKey) && isValidDailyHabits(habits),
    )
  ) {
    return {
      ok: false,
      error: 'Thiếu hoặc sai định dạng thói quen ngày dailyHabitsByDate.',
    };
  }

  if (!isValidUiPreferences(parsed.uiPreferences)) {
    return {
      ok: false,
      error: 'Thiếu hoặc sai định dạng tùy chọn giao diện uiPreferences.',
    };
  }

  return { ok: true, state: parsed as AppState };
}

/** Loads AppState from storage, recovering safely to initial state if stored JSON is corrupt. */
export function loadState(
  storage?: Storage,
  todayStr: string = toLocalDateString(new Date()),
): { state: AppState; recoveredFromError: boolean } {
  const targetStorage = resolveStorage(storage);
  if (!targetStorage) {
    return { state: createInitialState(todayStr), recoveredFromError: false };
  }

  let raw: string | null = null;
  try {
    raw = targetStorage.getItem(STORAGE_KEY);
  } catch {
    return { state: createInitialState(todayStr), recoveredFromError: true };
  }

  if (raw === null) {
    return { state: createInitialState(todayStr), recoveredFromError: false };
  }

  const parsed = validateAndParseBackup(raw);
  if (!parsed.ok) {
    return { state: createInitialState(todayStr), recoveredFromError: true };
  }

  return { state: parsed.state, recoveredFromError: false };
}

/** Persists AppState to storage under STORAGE_KEY without throwing on quota/access errors. */
export function saveState(state: AppState, storage?: Storage): boolean {
  const targetStorage = resolveStorage(storage);
  if (!targetStorage) {
    return false;
  }

  try {
    targetStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Serializes AppState into a formatted JSON string for export/backup. */
export function exportBackupJson(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

/** Updates profile.currentWeightKg to the latest weight log by date, or startWeightKg if empty. */
export function syncLatestWeightToProfile(
  profile: UserProfile,
  weightLogs: WeightLog[],
): UserProfile {
  if (weightLogs.length === 0) {
    return {
      ...profile,
      currentWeightKg: profile.startWeightKg,
    };
  }

  let latest = weightLogs[0];
  for (let i = 1; i < weightLogs.length; i += 1) {
    if (weightLogs[i].date >= latest.date) {
      latest = weightLogs[i];
    }
  }

  return {
    ...profile,
    currentWeightKg: latest.weightKg,
  };
}
