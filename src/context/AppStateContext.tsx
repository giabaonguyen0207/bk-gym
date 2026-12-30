import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { PHASE_DEFINITIONS } from '../data/exercises';
import { isValidTimeHhMm } from '../lib/dailyWellness';
import { getIsoWeekMonday, toLocalDateString } from '../lib/dateUtils';
import {
  calculateMacroTargets,
  type MacroTargets,
} from '../lib/nutritionCalculator';
import {
  buildWeeklySlots,
  toggleExamWeekMode,
  togglePausedWeek as togglePausedWeekEngine,
  updateSessionsPerWeek,
} from '../lib/scheduleEngine';
import {
  createInitialState,
  loadState,
  saveState,
  syncLatestWeightToProfile,
} from '../lib/storage';
import type {
  AppState,
  DailyHabits,
  FoodItem,
  NutritionLogEntry,
  PhaseNumber,
  SessionsPerWeek,
  UserProfile,
  WeeklySlot,
  WorkoutRecord,
} from '../types/domain';

export type AppStateActions = {
  addNutritionEntry: (dateStr: string, entry: NutritionLogEntry) => void;
  addNutritionEntries: (dateStr: string, entries: NutritionLogEntry[]) => void;
  updateNutritionMultiplier: (
    dateStr: string,
    entryId: string,
    multiplier: number,
  ) => void;
  removeNutritionEntry: (dateStr: string, entryId: string) => void;
  addCustomFood: (food: FoodItem) => void;
  adjustWater: (dateStr: string, deltaMl: number) => void;
  setSleepHours: (dateStr: string, hours: number | null) => void;
  setBedtimeLogged: (dateStr: string, time: string | null) => void;
  setDayReviewDone: (dateStr: string, done: boolean) => void;
  recordWorkout: (record: WorkoutRecord) => void;
  setSessionsPerWeek: (count: SessionsPerWeek) => void;
  setExamWeekMode: (enabled: boolean) => void;
  updateSlot: (
    slotId: string,
    patch: Partial<Omit<WeeklySlot, 'id'>>,
  ) => void;
  applyTimeToAllSlots: (startTime: string, endTime: string) => void;
  setPhase: (
    phase: PhaseNumber,
    resetScheduleToPhaseDefault?: boolean,
  ) => void;
  dismissPhasePrompt: (phase: PhaseNumber) => void;
  markDeloadCompleted: () => void;
  togglePausedWeek: (dateOrMondayStr: string) => void;
  restartFromWeekOne: (options?: { clearHistory?: boolean }) => void;
  addWeightLog: (dateStr: string, weightKg: number) => void;
  deleteWeightLog: (dateStr: string) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  setTheme: (theme: 'dark' | 'light') => void;
  setBrowserNotifications: (enabled: boolean) => void;
  importBackup: (state: AppState) => void;
  resetAllData: () => void;
};

export type AppStateContextValue = {
  state: AppState;
  todayStr: string;
  macroTargets: MacroTargets;
  activeSessionsPerWeek: SessionsPerWeek;
  recoveredFromError: boolean;
  actions: AppStateActions;
};

const DEFAULT_DAILY_HABITS: DailyHabits = {
  waterMl: 0,
  sleepHours: null,
};

const AppStateContext = createContext<AppStateContextValue | null>(null);

/** Provides persisted AppState, derived daily targets, and typed mutation actions. */
export function AppStateProvider({ children }: { children: ReactNode }) {
  const [todayStr, setTodayStr] = useState<string>(() =>
    toLocalDateString(new Date()),
  );

  useEffect(() => {
    const refreshToday = () => {
      const next = toLocalDateString(new Date());
      setTodayStr((prev) => (prev === next ? prev : next));
    };

    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      1,
    );
    const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
    const timeoutId = window.setTimeout(refreshToday, delayMs);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshToday();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [todayStr]);

  const [{ initialState, initialRecovered }] = useState(() => {
    const loaded = loadState(undefined, toLocalDateString(new Date()));
    return {
      initialState: loaded.state,
      initialRecovered: loaded.recoveredFromError,
    };
  });

  const [state, setState] = useState<AppState>(initialState);
  const [recoveredFromError, setRecoveredFromError] =
    useState<boolean>(initialRecovered);

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      const isDark = state.uiPreferences.theme === 'dark';
      document.documentElement.classList.toggle('dark', isDark);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', isDark ? '#090E1A' : '#F4F6FA');
      }
    }
  }, [state.uiPreferences.theme]);

  const activeSessionsPerWeek: SessionsPerWeek = state.schedule.examWeekMode
    ? 2
    : state.schedule.sessionsPerWeek;

  const currentYear = Number(todayStr.slice(0, 4)) || new Date().getFullYear();

  const macroTargets = useMemo(
    () =>
      calculateMacroTargets(
        state.profile,
        activeSessionsPerWeek,
        currentYear,
      ),
    [state.profile, activeSessionsPerWeek, currentYear],
  );

  const addNutritionEntry = useCallback(
    (dateStr: string, entry: NutritionLogEntry) => {
      setState((prev) => {
        const existing = prev.nutritionLogsByDate[dateStr] ?? [];
        return {
          ...prev,
          nutritionLogsByDate: {
            ...prev.nutritionLogsByDate,
            [dateStr]: [...existing, entry],
          },
        };
      });
    },
    [],
  );

  const addNutritionEntries = useCallback(
    (dateStr: string, entries: NutritionLogEntry[]) => {
      if (entries.length === 0) return;
      setState((prev) => {
        const existing = prev.nutritionLogsByDate[dateStr] ?? [];
        return {
          ...prev,
          nutritionLogsByDate: {
            ...prev.nutritionLogsByDate,
            [dateStr]: [...existing, ...entries],
          },
        };
      });
    },
    [],
  );

  const updateNutritionMultiplier = useCallback(
    (dateStr: string, entryId: string, multiplier: number) => {
      if (!Number.isFinite(multiplier) || multiplier <= 0) return;
      setState((prev) => {
        const existing = prev.nutritionLogsByDate[dateStr];
        if (!existing) return prev;
        return {
          ...prev,
          nutritionLogsByDate: {
            ...prev.nutritionLogsByDate,
            [dateStr]: existing.map((entry) =>
              entry.id === entryId ? { ...entry, multiplier } : entry,
            ),
          },
        };
      });
    },
    [],
  );

  const removeNutritionEntry = useCallback(
    (dateStr: string, entryId: string) => {
      setState((prev) => {
        const existing = prev.nutritionLogsByDate[dateStr];
        if (!existing) return prev;
        return {
          ...prev,
          nutritionLogsByDate: {
            ...prev.nutritionLogsByDate,
            [dateStr]: existing.filter((entry) => entry.id !== entryId),
          },
        };
      });
    },
    [],
  );

  const addCustomFood = useCallback((food: FoodItem) => {
    const customItem: FoodItem = { ...food, isCustom: true };
    setState((prev) => {
      const existingIndex = prev.customFoods.findIndex(
        (item) => item.id === customItem.id,
      );
      if (existingIndex === -1) {
        return {
          ...prev,
          customFoods: [...prev.customFoods, customItem],
        };
      }
      const nextFoods = [...prev.customFoods];
      nextFoods[existingIndex] = customItem;
      return {
        ...prev,
        customFoods: nextFoods,
      };
    });
  }, []);

  const adjustWater = useCallback((dateStr: string, deltaMl: number) => {
    if (!Number.isFinite(deltaMl)) return;
    setState((prev) => {
      const current = prev.dailyHabitsByDate[dateStr] ?? DEFAULT_DAILY_HABITS;
      return {
        ...prev,
        dailyHabitsByDate: {
          ...prev.dailyHabitsByDate,
          [dateStr]: {
            ...current,
            waterMl: Math.max(0, Math.round(current.waterMl + deltaMl)),
          },
        },
      };
    });
  }, []);

  const setSleepHours = useCallback((dateStr: string, hours: number | null) => {
    if (hours !== null && !Number.isFinite(hours)) return;
    const normalized =
      hours === null ? null : Math.max(0, Math.min(24, hours));
    setState((prev) => {
      const current = prev.dailyHabitsByDate[dateStr] ?? DEFAULT_DAILY_HABITS;
      return {
        ...prev,
        dailyHabitsByDate: {
          ...prev.dailyHabitsByDate,
          [dateStr]: {
            ...current,
            sleepHours: normalized,
          },
        },
      };
    });
  }, []);

  const setBedtimeLogged = useCallback(
    (dateStr: string, time: string | null) => {
      if (time !== null && !isValidTimeHhMm(time)) return;
      setState((prev) => {
        const current = prev.dailyHabitsByDate[dateStr] ?? DEFAULT_DAILY_HABITS;
        return {
          ...prev,
          dailyHabitsByDate: {
            ...prev.dailyHabitsByDate,
            [dateStr]: {
              ...current,
              bedtimeLogged: time,
            },
          },
        };
      });
    },
    [],
  );

  const setDayReviewDone = useCallback((dateStr: string, done: boolean) => {
    setState((prev) => {
      const current = prev.dailyHabitsByDate[dateStr] ?? DEFAULT_DAILY_HABITS;
      return {
        ...prev,
        dailyHabitsByDate: {
          ...prev.dailyHabitsByDate,
          [dateStr]: {
            ...current,
            dayReviewDone: done,
          },
        },
      };
    });
  }, []);

  const recordWorkout = useCallback((record: WorkoutRecord) => {
    setState((prev) => {
      const existingIndex = prev.workoutHistory.findIndex(
        (item) => item.id === record.id,
      );
      if (existingIndex === -1) {
        return {
          ...prev,
          workoutHistory: [...prev.workoutHistory, record],
        };
      }
      const nextHistory = [...prev.workoutHistory];
      nextHistory[existingIndex] = record;
      return {
        ...prev,
        workoutHistory: nextHistory,
      };
    });
  }, []);

  const setSessionsPerWeek = useCallback(
    (count: SessionsPerWeek) => {
      setState((prev) => ({
        ...prev,
        schedule: updateSessionsPerWeek(prev.schedule, count, todayStr),
      }));
    },
    [todayStr],
  );

  const setExamWeekMode = useCallback(
    (enabled: boolean) => {
      setState((prev) => ({
        ...prev,
        schedule: toggleExamWeekMode(prev.schedule, enabled, todayStr),
      }));
    },
    [todayStr],
  );

  const updateSlot = useCallback(
    (slotId: string, patch: Partial<Omit<WeeklySlot, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        schedule: {
          ...prev.schedule,
          weeklySlots: prev.schedule.weeklySlots.map((slot) =>
            slot.id === slotId ? { ...slot, ...patch } : slot,
          ),
        },
      }));
    },
    [],
  );

  const applyTimeToAllSlots = useCallback(
    (startTime: string, endTime: string) => {
      setState((prev) => ({
        ...prev,
        schedule: {
          ...prev.schedule,
          defaultStartTime: startTime,
          defaultEndTime: endTime,
          weeklySlots: prev.schedule.weeklySlots.map((slot) => ({
            ...slot,
            startTime,
            endTime,
          })),
          savedSlotsBeforeExam: prev.schedule.savedSlotsBeforeExam
            ? prev.schedule.savedSlotsBeforeExam.map((slot) => ({
                ...slot,
                startTime,
                endTime,
              }))
            : null,
        },
      }));
    },
    [],
  );

  const setPhase = useCallback(
    (phase: PhaseNumber, resetScheduleToPhaseDefault = false) => {
      setState((prev) => {
        const changed = prev.schedule.currentPhase !== phase;
        let nextSchedule = {
          ...prev.schedule,
          currentPhase: phase,
          dismissedPhasePromptForPhase: changed
            ? null
            : prev.schedule.dismissedPhasePromptForPhase,
        };
        if (resetScheduleToPhaseDefault) {
          nextSchedule = updateSessionsPerWeek(
            nextSchedule,
            PHASE_DEFINITIONS[phase].defaultSessions,
            todayStr,
          );
        }
        return {
          ...prev,
          schedule: nextSchedule,
        };
      });
    },
    [todayStr],
  );

  const dismissPhasePrompt = useCallback((phase: PhaseNumber) => {
    setState((prev) => ({
      ...prev,
      schedule: {
        ...prev.schedule,
        dismissedPhasePromptForPhase: phase,
      },
    }));
  }, []);

  const markDeloadCompleted = useCallback(() => {
    setState((prev) => ({
      ...prev,
      schedule: {
        ...prev.schedule,
        lastDeloadWeekMonday: getIsoWeekMonday(todayStr),
      },
    }));
  }, [todayStr]);

  const togglePausedWeek = useCallback((dateOrMondayStr: string) => {
    setState((prev) => ({
      ...prev,
      schedule: togglePausedWeekEngine(prev.schedule, dateOrMondayStr),
    }));
  }, []);

  const restartFromWeekOne = useCallback(
    (options?: { clearHistory?: boolean }) => {
      const clearHistory = Boolean(options?.clearHistory);
      const currentMonday = getIsoWeekMonday(todayStr);

      setState((prev) => {
        const nextWeeklySlots = prev.schedule.examWeekMode
          ? (prev.schedule.savedSlotsBeforeExam?.map((slot) => ({ ...slot })) ??
            buildWeeklySlots(
              prev.schedule.sessionsPerWeek,
              prev.schedule.defaultStartTime,
              prev.schedule.defaultEndTime,
            ))
          : prev.schedule.weeklySlots.map((slot) => ({ ...slot }));

        return {
          ...prev,
          profile: {
            ...prev.profile,
            startDate: todayStr,
            currentWeightKg: clearHistory
              ? prev.profile.startWeightKg
              : prev.profile.currentWeightKg,
          },
          schedule: {
            ...prev.schedule,
            currentPhase: 1,
            dismissedPhasePromptForPhase: null,
            examWeekMode: false,
            savedSlotsBeforeExam: null,
            weeklySlots: nextWeeklySlots,
            abAnchorWeekMonday: currentMonday,
            lastDeloadWeekMonday: null,
            pausedWeekMondays: [],
            weeklyTargetsByWeek: {
              [currentMonday]: prev.schedule.sessionsPerWeek,
            },
          },
          ...(clearHistory
            ? {
                workoutHistory: [],
                nutritionLogsByDate: {},
                dailyHabitsByDate: {},
                weightLogs: [],
              }
            : {}),
        };
      });
    },
    [todayStr],
  );

  const addWeightLog = useCallback((dateStr: string, weightKg: number) => {
    if (!Number.isFinite(weightKg) || weightKg <= 0) return;
    setState((prev) => {
      const filtered = prev.weightLogs.filter((log) => log.date !== dateStr);
      const nextWeightLogs = [...filtered, { date: dateStr, weightKg }].sort(
        (a, b) => a.date.localeCompare(b.date),
      );
      return {
        ...prev,
        weightLogs: nextWeightLogs,
        profile: syncLatestWeightToProfile(prev.profile, nextWeightLogs),
      };
    });
  }, []);

  const deleteWeightLog = useCallback((dateStr: string) => {
    setState((prev) => {
      const nextWeightLogs = prev.weightLogs.filter(
        (log) => log.date !== dateStr,
      );
      return {
        ...prev,
        weightLogs: nextWeightLogs,
        profile: syncLatestWeightToProfile(prev.profile, nextWeightLogs),
      };
    });
  }, []);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        ...patch,
      },
    }));
  }, []);

  const setTheme = useCallback((theme: 'dark' | 'light') => {
    setState((prev) => ({
      ...prev,
      uiPreferences: {
        ...prev.uiPreferences,
        theme,
      },
    }));
  }, []);

  const setBrowserNotifications = useCallback((enabled: boolean) => {
    setState((prev) => ({
      ...prev,
      uiPreferences: {
        ...prev.uiPreferences,
        browserNotificationsEnabled: enabled,
      },
    }));
  }, []);

  const importBackup = useCallback((nextState: AppState) => {
    setRecoveredFromError(false);
    setState(nextState);
  }, []);

  const resetAllData = useCallback(() => {
    setRecoveredFromError(false);
    setState(createInitialState(todayStr));
  }, [todayStr]);

  const actions = useMemo<AppStateActions>(
    () => ({
      addNutritionEntry,
      addNutritionEntries,
      updateNutritionMultiplier,
      removeNutritionEntry,
      addCustomFood,
      adjustWater,
      setSleepHours,
      setBedtimeLogged,
      setDayReviewDone,
      recordWorkout,
      setSessionsPerWeek,
      setExamWeekMode,
      updateSlot,
      applyTimeToAllSlots,
      setPhase,
      dismissPhasePrompt,
      markDeloadCompleted,
      togglePausedWeek,
      restartFromWeekOne,
      addWeightLog,
      deleteWeightLog,
      updateProfile,
      setTheme,
      setBrowserNotifications,
      importBackup,
      resetAllData,
    }),
    [
      addNutritionEntry,
      addNutritionEntries,
      updateNutritionMultiplier,
      removeNutritionEntry,
      addCustomFood,
      adjustWater,
      setSleepHours,
      setBedtimeLogged,
      setDayReviewDone,
      recordWorkout,
      setSessionsPerWeek,
      setExamWeekMode,
      updateSlot,
      applyTimeToAllSlots,
      setPhase,
      dismissPhasePrompt,
      markDeloadCompleted,
      togglePausedWeek,
      restartFromWeekOne,
      addWeightLog,
      deleteWeightLog,
      updateProfile,
      setTheme,
      setBrowserNotifications,
      importBackup,
      resetAllData,
    ],
  );

  const value = useMemo<AppStateContextValue>(
    () => ({
      state,
      todayStr,
      macroTargets,
      activeSessionsPerWeek,
      recoveredFromError,
      actions,
    }),
    [
      state,
      todayStr,
      macroTargets,
      activeSessionsPerWeek,
      recoveredFromError,
      actions,
    ],
  );

  return (
    <AppStateContext.Provider value={value}>
      {children}
    </AppStateContext.Provider>
  );
}

/** Consumes the AppStateContext; throws if called outside AppStateProvider. */
export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within an AppStateProvider');
  }
  return ctx;
}
