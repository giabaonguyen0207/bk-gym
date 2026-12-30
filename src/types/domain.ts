export const SCHEMA_VERSION = 1;
export const STORAGE_KEY = 'bk_gym_companion_v1';

export type PhaseNumber = 1 | 2 | 3 | 4;
export type GoalMode = 'lean_bulk' | 'maintain' | 'mini_cut';
export type SessionsPerWeek = 2 | 3 | 4 | 5;
export type MealSlotId = 'breakfast' | 'lunch' | 'snack' | 'dinner';
export type DayFilterMode = 'home_and_out' | 'out_only' | 'convenient';
export type FoodRole = 'protein' | 'carbs' | 'fat_recovery';
export type FoodContext = 'home' | 'outside' | 'convenient';
export type PortionSize = 'small' | 'medium' | 'large';
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type NutritionStatus =
  | 'under'
  | 'low_protein_high_cal'
  | 'on_target'
  | 'over';

export type Exercise = {
  id: string;
  nameVi: string;
  nameEn: string;
  muscles: string[];
  cue: string;
  alternativeIds: string[];
  isCompound: boolean;
};

export type WorkoutSetTarget = {
  exerciseId: string;
  sets: number;
  reps: string;
  restSeconds: number;
};

export type WorkoutTemplate = {
  id: string;
  title: string;
  focus: string;
  estimatedMinutes: number;
  exercises: WorkoutSetTarget[];
};

export type WeeklySlot = {
  id: string;
  weekday: Weekday;
  templateId: string;
  startTime: string;
  endTime: string;
};

export type FoodItem = {
  id: string;
  name: string;
  servingLabel: string;
  role: FoodRole;
  context: FoodContext;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  muscleNote: string;
  homeCategory?: 'rice' | 'savory' | 'soup_veg';
  isCustom?: boolean;
};

export type MealTemplate = {
  id: string;
  slot: MealSlotId;
  title: string;
  context: FoodContext;
  itemIds: string[];
};

export type NutritionLogEntry = {
  id: string;
  foodId: string | null;
  name: string;
  servingLabel: string;
  slot: MealSlotId;
  context: FoodContext;
  multiplier: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  loggedAt: string;
  isHomeComposed?: boolean;
};

export type CompletedSet = {
  setNumber: number;
  weightKg: number;
  reps: number;
  done: boolean;
};

export type CompletedExercise = {
  exerciseId: string;
  exerciseName: string;
  sets: CompletedSet[];
};

export type WorkoutRecord = {
  id: string;
  date: string;
  templateId: string;
  title: string;
  durationMinutes: number;
  totalVolumeKg: number;
  exercises: CompletedExercise[];
  completedAt: string;
};

export type WeightLog = {
  date: string;
  weightKg: number;
};

export type DailyHabits = {
  waterMl: number;
  sleepHours: number | null;
  bedtimeLogged?: string | null;
  dayReviewDone?: boolean;
};

export type UserProfile = {
  birthYear: number;
  heightCm: number;
  startWeightKg: number;
  currentWeightKg: number;
  targetWeightKg: number;
  startDate: string;
  defaultDayMode: DayFilterMode;
  goalMode: GoalMode;
  waterTargetMl: number;
  targetWakeTime?: string;
  manualMacroOverride: {
    enabled: boolean;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  };
};

export type ScheduleState = {
  currentPhase: PhaseNumber;
  dismissedPhasePromptForPhase: PhaseNumber | null;
  examWeekMode: boolean;
  sessionsPerWeek: SessionsPerWeek;
  defaultStartTime: string;
  defaultEndTime: string;
  weeklySlots: WeeklySlot[];
  savedSlotsBeforeExam: WeeklySlot[] | null;
  abAnchorWeekMonday: string;
  lastDeloadWeekMonday: string | null;
  pausedWeekMondays?: string[];
  weeklyTargetsByWeek: Record<string, number>;
};

export type UiPreferences = {
  theme: 'dark' | 'light';
  browserNotificationsEnabled: boolean;
  reminderLeadMinutes: [number, number];
};

export type AppState = {
  schemaVersion: 1;
  profile: UserProfile;
  schedule: ScheduleState;
  workoutHistory: WorkoutRecord[];
  nutritionLogsByDate: Record<string, NutritionLogEntry[]>;
  customFoods: FoodItem[];
  weightLogs: WeightLog[];
  dailyHabitsByDate: Record<string, DailyHabits>;
  uiPreferences: UiPreferences;
};
