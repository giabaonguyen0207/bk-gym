import { act, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppStateProvider, useAppState } from '../../context/AppStateContext';
import {
  SCHEMA_VERSION,
  STORAGE_KEY,
  type AppState,
  type FoodItem,
  type NutritionLogEntry,
  type UserProfile,
  type WorkoutRecord,
} from '../../types/domain';
import {
  createInitialState,
  exportBackupJson,
  loadState,
  saveState,
  syncLatestWeightToProfile,
  validateAndParseBackup,
} from '../storage';

function makeMemoryStorage(initial: Record<string, string> = {}): Storage {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function makeNutritionEntry(id: string, calories = 300): NutritionLogEntry {
  return {
    id,
    foodId: 'com_trang',
    name: 'Cơm trắng',
    servingLabel: '1 chén',
    slot: 'lunch',
    context: 'home',
    multiplier: 1,
    calories,
    proteinG: 20,
    carbsG: 40,
    fatG: 5,
    loggedAt: '2026-12-26T12:00:00.000Z',
  };
}

function makeWorkout(id: string, date = '2026-12-26'): WorkoutRecord {
  return {
    id,
    date,
    templateId: 'fb_a',
    title: 'Full Body A',
    durationMinutes: 50,
    totalVolumeKg: 2400,
    exercises: [],
    completedAt: `${date}T18:00:00.000Z`,
  };
}

describe('storage', () => {
  it('creates initial state seeded with student defaults and current week Monday snapshot', () => {
    const state = createInitialState('2026-12-26');

    expect(state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(state.schemaVersion).toBe(1);
    expect(state.profile.birthYear).toBe(2007);
    expect(state.profile.heightCm).toBe(164);
    expect(state.profile.startWeightKg).toBe(55);
    expect(state.profile.currentWeightKg).toBe(55);
    expect(state.profile.targetWeightKg).toBe(63);
    expect(state.profile.startDate).toBe('2026-12-26');
    expect(state.profile.defaultDayMode).toBe('home_and_out');
    expect(state.profile.goalMode).toBe('lean_bulk');

    expect(state.schedule.currentPhase).toBe(1);
    expect(state.schedule.sessionsPerWeek).toBe(3);
    expect(state.schedule.defaultStartTime).toBe('17:00');
    expect(state.schedule.defaultEndTime).toBe('18:00');
    expect(state.schedule.abAnchorWeekMonday).toBe('2026-12-21');
    expect(state.schedule.weeklyTargetsByWeek).toEqual({
      '2026-12-21': 3,
    });
    expect(state.schedule.weeklySlots).toHaveLength(3);
    expect(state.uiPreferences.theme).toBe('dark');
  });

  it('round-trips state via saveState and loadState using bk_gym_companion_v1', () => {
    const memoryStorage = makeMemoryStorage();
    const initial = createInitialState('2026-12-26');
    initial.profile.currentWeightKg = 57.5;
    initial.workoutHistory.push(makeWorkout('w_1'));

    const saved = saveState(initial, memoryStorage);
    expect(saved).toBe(true);
    expect(memoryStorage.getItem(STORAGE_KEY)).not.toBeNull();
    expect(STORAGE_KEY).toBe('bk_gym_companion_v1');

    const loaded = loadState(memoryStorage, '2026-12-26');
    expect(loaded.recoveredFromError).toBe(false);
    expect(loaded.state).toEqual(initial);
  });

  it('returns clean initial state with recoveredFromError=false when storage is empty', () => {
    const memoryStorage = makeMemoryStorage();
    const loaded = loadState(memoryStorage, '2026-12-26');

    expect(loaded.recoveredFromError).toBe(false);
    expect(loaded.state).toEqual(createInitialState('2026-12-26'));
  });

  it('recovers gracefully without throwing when localStorage contains corrupt JSON or invalid schema', () => {
    const corruptStorage = makeMemoryStorage({
      [STORAGE_KEY]: '{not valid json!!!',
    });
    const recovered = loadState(corruptStorage, '2026-12-26');
    expect(recovered.recoveredFromError).toBe(true);
    expect(recovered.state).toEqual(createInitialState('2026-12-26'));

    const wrongVersionStorage = makeMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({
        ...createInitialState('2026-12-26'),
        schemaVersion: 99,
      }),
    });
    const recoveredVersion = loadState(wrongVersionStorage, '2026-12-26');
    expect(recoveredVersion.recoveredFromError).toBe(true);
    expect(recoveredVersion.state).toEqual(createInitialState('2026-12-26'));
  });

  it('validates exported backups and rejects malformed JSON, wrong schemaVersion, or missing required keys', () => {
    const state = createInitialState('2026-12-26');
    state.weightLogs.push({ date: '2026-12-26', weightKg: 55.4 });
    const json = exportBackupJson(state);

    const valid = validateAndParseBackup(json);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.state).toEqual(state);
    }

    expect(validateAndParseBackup('{broken')).toMatchObject({ ok: false });

    const wrongVersion = validateAndParseBackup(
      JSON.stringify({ ...state, schemaVersion: 99 }),
    );
    expect(wrongVersion.ok).toBe(false);

    const missingProfile = { ...state } as Partial<AppState>;
    delete missingProfile.profile;
    expect(validateAndParseBackup(JSON.stringify(missingProfile)).ok).toBe(
      false,
    );

    const missingSchedule = { ...state } as Partial<AppState>;
    delete missingSchedule.schedule;
    expect(validateAndParseBackup(JSON.stringify(missingSchedule)).ok).toBe(
      false,
    );

    const missingWorkouts = { ...state } as Partial<AppState>;
    delete missingWorkouts.workoutHistory;
    expect(validateAndParseBackup(JSON.stringify(missingWorkouts)).ok).toBe(
      false,
    );

    const wrongFieldType = {
      ...state,
      profile: { ...state.profile, birthYear: '2007' },
    };
    expect(validateAndParseBackup(JSON.stringify(wrongFieldType)).ok).toBe(
      false,
    );
  });

  it('rejects invalid dates/keys, malformed workout exercises/sets, and out-of-range numbers', () => {
    const base = createInitialState('2026-12-26');

    const badCases: Array<(s: AppState) => void> = [
      (s) => {
        s.profile.startDate = '2026-02-30';
      },
      (s) => {
        s.schedule.abAnchorWeekMonday = '2026-12- ';
      },
      (s) => {
        s.schedule.lastDeloadWeekMonday = '2026-04-31';
      },
      (s) => {
        s.schedule.weeklyTargetsByWeek = { '2026-02-30': 3 };
      },
      (s) => {
        s.schedule.weeklyTargetsByWeek = { '2026-12-21': 8 };
      },
      (s) => {
        s.weightLogs = [{ date: '2026-02-30', weightKg: 55 }];
      },
      (s) => {
        s.weightLogs = [{ date: '2026-12-26', weightKg: 0 }];
      },
      (s) => {
        s.nutritionLogsByDate = { 'not-a-date': [makeNutritionEntry('e1')] };
      },
      (s) => {
        s.nutritionLogsByDate = {
          '2026-12-26': [{ ...makeNutritionEntry('e1'), multiplier: 25 }],
        };
      },
      (s) => {
        s.nutritionLogsByDate = {
          '2026-12-26': [{ ...makeNutritionEntry('e1'), calories: -10 }],
        };
      },
      (s) => {
        s.dailyHabitsByDate = {
          '2026-13-01': { waterMl: 500, sleepHours: 7 },
        };
      },
      (s) => {
        s.profile.birthYear = 1850;
      },
      (s) => {
        s.profile.heightCm = 0;
      },
      (s) => {
        s.profile.waterTargetMl = 20000;
      },
      (s) => {
        s.profile.manualMacroOverride.calories = 200;
      },
      (s) => {
        s.profile.manualMacroOverride.proteinG = 1500;
      },
      (s) => {
        s.workoutHistory = [
          {
            ...makeWorkout('w1', '2026-02-30'),
          },
        ];
      },
      (s) => {
        s.workoutHistory = [
          {
            ...makeWorkout('w1'),
            exercises: [
              {
                exerciseId: 'barbell_squat',
                exerciseName: 'Squat',
                sets: [{ setNumber: 1, weightKg: -5, reps: 8, done: true }],
              },
            ],
          },
        ];
      },
      (s) => {
        s.workoutHistory = [
          {
            ...makeWorkout('w1'),
            exercises: [
              {
                exerciseId: '',
                exerciseName: 'Squat',
                sets: [],
              },
            ],
          },
        ];
      },
    ];

    for (const mutate of badCases) {
      const candidate = structuredClone(base);
      mutate(candidate);
      expect(validateAndParseBackup(JSON.stringify(candidate)).ok).toBe(false);
    }

    // Valid deep workout record passes
    const validDeep = structuredClone(base);
    validDeep.workoutHistory = [
      {
        ...makeWorkout('w_ok'),
        exercises: [
          {
            exerciseId: 'barbell_squat',
            exerciseName: 'Squat tạ đòn',
            sets: [{ setNumber: 1, weightKg: 60, reps: 8, done: true }],
          },
        ],
      },
    ];
    expect(validateAndParseBackup(JSON.stringify(validDeep)).ok).toBe(true);

    // manualMacroOverride.carbsG matches ProgressTab upper bound (0..1500)
    const validMaxCarbs = structuredClone(base);
    validMaxCarbs.profile.manualMacroOverride.carbsG = 1500;
    expect(validateAndParseBackup(JSON.stringify(validMaxCarbs)).ok).toBe(true);

    const overMaxCarbs = structuredClone(base);
    overMaxCarbs.profile.manualMacroOverride.carbsG = 1501;
    expect(validateAndParseBackup(JSON.stringify(overMaxCarbs)).ok).toBe(false);

    // Backward compatibility: legacy schemaVersion 1 backups without targetWakeTime/bedtimeLogged/dayReviewDone still pass
    const legacyBackup = structuredClone(base);
    delete legacyBackup.profile.targetWakeTime;
    legacyBackup.dailyHabitsByDate['2026-12-26'] = {
      waterMl: 1500,
      sleepHours: 7.5,
    };
    expect(validateAndParseBackup(JSON.stringify(legacyBackup)).ok).toBe(true);

    // Invalid optional time fields are rejected
    const badWake = structuredClone(base);
    badWake.profile.targetWakeTime = '25:99';
    expect(validateAndParseBackup(JSON.stringify(badWake)).ok).toBe(false);

    const badBedtime = structuredClone(base);
    badBedtime.dailyHabitsByDate['2026-12-26'] = {
      waterMl: 1000,
      sleepHours: 7,
      bedtimeLogged: '29:00',
    };
    expect(validateAndParseBackup(JSON.stringify(badBedtime)).ok).toBe(false);

    // pausedWeekMondays optional & validated
    const validPaused = structuredClone(base);
    validPaused.schedule.pausedWeekMondays = ['2026-12-21'];
    expect(validateAndParseBackup(JSON.stringify(validPaused)).ok).toBe(true);

    const badPaused = structuredClone(base);
    badPaused.schedule.pausedWeekMondays = ['2026-02-30'];
    expect(validateAndParseBackup(JSON.stringify(badPaused)).ok).toBe(false);
  });

  it('syncs latest weight by date (not array tail) and falls back to startWeightKg when empty', () => {
    const baseProfile: UserProfile = createInitialState('2026-12-26').profile;

    const syncedLatest = syncLatestWeightToProfile(baseProfile, [
      { date: '2026-12-20', weightKg: 55.2 },
      { date: '2026-12-28', weightKg: 56.4 },
      { date: '2026-12-24', weightKg: 55.8 },
    ]);
    expect(syncedLatest.currentWeightKg).toBe(56.4);

    const syncedEmpty = syncLatestWeightToProfile(syncedLatest, []);
    expect(syncedEmpty.currentWeightKg).toBe(baseProfile.startWeightKg);
  });
});

describe('AppStateContext', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('provides state, derived macroTargets/activeSessionsPerWeek, persists changes, and syncs dark class', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 26, 10, 0, 0));

    let latestCtx!: ReturnType<typeof useAppState>;

    function Probe() {
      const ctx = useAppState();
      latestCtx = ctx;
      return createElement(
        'div',
        null,
        createElement('span', { 'data-testid': 'today' }, ctx.todayStr),
        createElement(
          'span',
          { 'data-testid': 'cal' },
          String(ctx.macroTargets.calories),
        ),
        createElement(
          'span',
          { 'data-testid': 'sessions' },
          String(ctx.activeSessionsPerWeek),
        ),
        createElement(
          'span',
          { 'data-testid': 'recovered' },
          String(ctx.recoveredFromError),
        ),
      );
    }

    render(createElement(AppStateProvider, null, createElement(Probe)));

    expect(screen.getByTestId('today').textContent).toBe('2026-12-26');
    expect(screen.getByTestId('cal').textContent).toBe('2480');
    expect(screen.getByTestId('sessions').textContent).toBe('3');
    expect(screen.getByTestId('recovered').textContent).toBe('false');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Nutrition & habits mutations
    act(() => {
      latestCtx.actions.addNutritionEntry(
        '2026-12-26',
        makeNutritionEntry('n1', 350),
      );
      latestCtx.actions.addNutritionEntries('2026-12-26', [
        makeNutritionEntry('n2', 200),
      ]);
      latestCtx.actions.updateNutritionMultiplier('2026-12-26', 'n1', 1.5);
      latestCtx.actions.adjustWater('2026-12-26', 250);
      latestCtx.actions.setSleepHours('2026-12-26', 7.5);
    });

    expect(latestCtx.state.nutritionLogsByDate['2026-12-26']).toHaveLength(2);
    expect(
      latestCtx.state.nutritionLogsByDate['2026-12-26'][0].multiplier,
    ).toBe(1.5);
    expect(latestCtx.state.dailyHabitsByDate['2026-12-26']).toEqual({
      waterMl: 250,
      sleepHours: 7.5,
    });

    act(() => {
      latestCtx.actions.setBedtimeLogged('2026-12-26', '22:45');
      latestCtx.actions.setDayReviewDone('2026-12-26', true);
    });
    expect(latestCtx.state.dailyHabitsByDate['2026-12-26']).toEqual({
      waterMl: 250,
      sleepHours: 7.5,
      bedtimeLogged: '22:45',
      dayReviewDone: true,
    });

    // Invalid bedtime strings are ignored
    act(() => {
      latestCtx.actions.setBedtimeLogged('2026-12-26', '99:99');
    });
    expect(latestCtx.state.dailyHabitsByDate['2026-12-26'].bedtimeLogged).toBe(
      '22:45',
    );

    act(() => {
      latestCtx.actions.removeNutritionEntry('2026-12-26', 'n2');
    });
    expect(latestCtx.state.nutritionLogsByDate['2026-12-26']).toHaveLength(1);

    // Custom food & workout
    const customFood: FoodItem = {
      id: 'custom_1',
      name: 'Ức gà nhà luộc',
      servingLabel: '150 g',
      role: 'protein',
      context: 'home',
      calories: 240,
      proteinG: 45,
      carbsG: 0,
      fatG: 5,
      muscleNote: 'Đạm nạc chất lượng cao',
    };
    act(() => {
      latestCtx.actions.addCustomFood(customFood);
      latestCtx.actions.recordWorkout(makeWorkout('w1', '2026-12-26'));
    });
    expect(latestCtx.state.customFoods).toHaveLength(1);
    expect(latestCtx.state.customFoods[0].isCustom).toBe(true);
    expect(latestCtx.state.workoutHistory).toHaveLength(1);

    // Schedule, exam week, phase, deload
    act(() => {
      latestCtx.actions.setSessionsPerWeek(4);
    });
    expect(latestCtx.activeSessionsPerWeek).toBe(4);
    expect(latestCtx.macroTargets.calories).toBe(2550);

    act(() => {
      latestCtx.actions.setExamWeekMode(true);
    });
    expect(latestCtx.activeSessionsPerWeek).toBe(2);

    act(() => {
      latestCtx.actions.setExamWeekMode(false);
      latestCtx.actions.updateSlot('slot_1', {
        startTime: '18:00',
        endTime: '19:00',
      });
    });
    expect(latestCtx.state.schedule.weeklySlots[0].startTime).toBe('18:00');

    act(() => {
      latestCtx.actions.applyTimeToAllSlots('19:00', '20:15');
      latestCtx.actions.dismissPhasePrompt(2);
      latestCtx.actions.setPhase(2, true);
      latestCtx.actions.markDeloadCompleted();
    });
    expect(
      latestCtx.state.schedule.weeklySlots.every((s) => s.startTime === '19:00'),
    ).toBe(true);
    expect(latestCtx.state.schedule.currentPhase).toBe(2);
    expect(latestCtx.state.schedule.dismissedPhasePromptForPhase).toBeNull();
    expect(latestCtx.state.schedule.sessionsPerWeek).toBe(4);
    expect(latestCtx.state.schedule.lastDeloadWeekMonday).toBe('2026-12-21');

    // Weight logs: add out-of-order, replace same date, delete, and verify profile weight sync
    act(() => {
      latestCtx.actions.addWeightLog('2026-12-24', 55.6);
      latestCtx.actions.addWeightLog('2026-12-26', 56.2);
      latestCtx.actions.addWeightLog('2026-12-22', 55.2);
      latestCtx.actions.addWeightLog('2026-12-26', 56.5);
    });
    expect(latestCtx.state.weightLogs).toEqual([
      { date: '2026-12-22', weightKg: 55.2 },
      { date: '2026-12-24', weightKg: 55.6 },
      { date: '2026-12-26', weightKg: 56.5 },
    ]);
    expect(latestCtx.state.profile.currentWeightKg).toBe(56.5);

    act(() => {
      latestCtx.actions.deleteWeightLog('2026-12-26');
    });
    expect(latestCtx.state.profile.currentWeightKg).toBe(55.6);

    // Theme & notifications & profile
    act(() => {
      latestCtx.actions.setTheme('light');
      latestCtx.actions.setBrowserNotifications(true);
      latestCtx.actions.updateProfile({ waterTargetMl: 3000 });
    });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(latestCtx.state.uiPreferences.browserNotificationsEnabled).toBe(
      true,
    );
    expect(latestCtx.state.profile.waterTargetMl).toBe(3000);

    // Persisted in localStorage
    const persisted = loadState(window.localStorage, '2026-12-26');
    expect(persisted.recoveredFromError).toBe(false);
    expect(persisted.state.profile.waterTargetMl).toBe(3000);

    // importBackup and resetAllData
    const imported = createInitialState('2026-12-26');
    imported.profile.targetWeightKg = 65;
    act(() => {
      latestCtx.actions.importBackup(imported);
    });
    expect(latestCtx.state.profile.targetWeightKg).toBe(65);

    act(() => {
      latestCtx.actions.resetAllData();
    });
    expect(latestCtx.state.profile.targetWeightKg).toBe(63);
    expect(latestCtx.state.weightLogs).toEqual([]);

    vi.useRealTimers();
  });

  it('surfaces recoveredFromError=true when localStorage has corrupt JSON on mount', () => {
    window.localStorage.setItem(STORAGE_KEY, '{corrupt');

    function Probe() {
      const { recoveredFromError } = useAppState();
      return createElement(
        'span',
        { 'data-testid': 'flag' },
        String(recoveredFromError),
      );
    }

    render(createElement(AppStateProvider, null, createElement(Probe)));

    expect(screen.getByTestId('flag').textContent).toBe('true');
  });

  it('refreshes todayStr reactively across midnight via visibilitychange and timeout', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 26, 23, 59, 0));

    function Probe() {
      const { todayStr } = useAppState();
      return createElement('span', { 'data-testid': 'today-live' }, todayStr);
    }

    render(createElement(AppStateProvider, null, createElement(Probe)));
    expect(screen.getByTestId('today-live').textContent).toBe('2026-12-26');

    // Midnight timeout advances todayStr automatically
    act(() => {
      vi.advanceTimersByTime(62_000);
    });
    expect(screen.getByTestId('today-live').textContent).toBe('2026-12-27');

    // Visibility wake refreshes todayStr immediately if clock jumped
    vi.setSystemTime(new Date(2026, 11, 28, 8, 0, 0));
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      configurable: true,
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByTestId('today-live').textContent).toBe('2026-12-28');

    vi.useRealTimers();
  });

  it('supports togglePausedWeek and restartFromWeekOne keeping or clearing history', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 28, 9, 0, 0));
    const seeded = createInitialState('2026-11-30');
    seeded.schedule.currentPhase = 2;
    seeded.workoutHistory = [makeWorkout('w_keep', '2026-12-21')];
    seeded.weightLogs = [{ date: '2026-12-21', weightKg: 57 }];
    seeded.profile.currentWeightKg = 57;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));

    let latestCtx!: ReturnType<typeof useAppState>;
    function Probe() {
      latestCtx = useAppState();
      return null;
    }
    render(createElement(AppStateProvider, null, createElement(Probe)));

    act(() => {
      latestCtx.actions.togglePausedWeek('2026-12-28');
    });
    expect(latestCtx.state.schedule.pausedWeekMondays).toEqual(['2026-12-28']);

    // Restart to Week 1 keeping history
    act(() => {
      latestCtx.actions.restartFromWeekOne({ clearHistory: false });
    });
    expect(latestCtx.state.profile.startDate).toBe('2026-12-28');
    expect(latestCtx.state.schedule.currentPhase).toBe(1);
    expect(latestCtx.state.schedule.pausedWeekMondays).toEqual([]);
    expect(latestCtx.state.workoutHistory).toHaveLength(1);
    expect(latestCtx.state.profile.currentWeightKg).toBe(57);

    // Restart to Week 1 clearing history
    act(() => {
      latestCtx.actions.restartFromWeekOne({ clearHistory: true });
    });
    expect(latestCtx.state.workoutHistory).toEqual([]);
    expect(latestCtx.state.weightLogs).toEqual([]);
    expect(latestCtx.state.profile.currentWeightKg).toBe(55);

    vi.useRealTimers();
  });
});
