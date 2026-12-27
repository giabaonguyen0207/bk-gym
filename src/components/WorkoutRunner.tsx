import {
  ArrowLeft,
  ArrowLeftRight,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Pause,
  Play,
  Plus,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import {
  EXERCISES_BY_ID,
  PHASE_DEFINITIONS,
  WARMUP_CHECKLIST,
  WORKOUT_TEMPLATES_BY_ID,
} from '../data/exercises';
import { playRestCompleteChime, unlockAudio } from '../lib/audioChime';
import type { CompletedSet, WorkoutRecord } from '../types/domain';

type ActiveExerciseItem = {
  slotIndex: number;
  exerciseId: string;
  targetReps: string;
  restSeconds: number;
  sets: CompletedSet[];
};

type RestTimerState = {
  endAtMs: number | null;
  pausedRemainingSeconds: number;
  remainingSeconds: number;
  totalSeconds: number;
  paused: boolean;
  exerciseName: string;
  startedToken: number;
};

type PreviousPerformance = {
  lastWeightKg: number;
  lastReps: number;
  bestWeightKg: number;
  lastDate: string;
};

function createWorkoutRecordId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `workout_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function parseInitialReps(repsSpec: string): number {
  const match = /\d+/.exec(repsSpec);
  if (!match) return 10;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 10;
}

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = String(Math.floor(clamped / 60)).padStart(2, '0');
  const secs = String(clamped % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function findPreviousPerformance(
  workoutHistory: WorkoutRecord[],
  exerciseId: string,
): PreviousPerformance | null {
  const sorted = [...workoutHistory].sort((a, b) =>
    b.completedAt.localeCompare(a.completedAt),
  );

  let bestWeightKg = 0;
  let lastSessionMatch: {
    weightKg: number;
    reps: number;
    date: string;
  } | null = null;

  for (const record of sorted) {
    for (const ex of record.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      const doneSets = ex.sets.filter((s) => s.done);
      if (doneSets.length === 0) continue;

      let sessionBestSet = doneSets[0];
      for (const s of doneSets) {
        if (
          s.weightKg > sessionBestSet.weightKg ||
          (s.weightKg === sessionBestSet.weightKg &&
            s.reps > sessionBestSet.reps)
        ) {
          sessionBestSet = s;
        }
        if (s.reps > 0 && s.weightKg > bestWeightKg) {
          bestWeightKg = s.weightKg;
        }
      }

      if (!lastSessionMatch) {
        lastSessionMatch = {
          weightKg: sessionBestSet.weightKg,
          reps: sessionBestSet.reps,
          date: record.date,
        };
      }
    }
  }

  if (!lastSessionMatch) return null;

  return {
    lastWeightKg: lastSessionMatch.weightKg,
    lastReps: lastSessionMatch.reps,
    bestWeightKg,
    lastDate: lastSessionMatch.date,
  };
}

/** Live workout runner with warm-up checklist, exercise swap, set logging, and rest chime timer. */
export function WorkoutRunner({
  templateId,
  onFinish,
  onCancel,
}: {
  templateId: string;
  onFinish: (record: WorkoutRecord) => void;
  onCancel: () => void;
}) {
  const { state, todayStr } = useAppState();
  const template = WORKOUT_TEMPLATES_BY_ID[templateId];
  const phaseDef = PHASE_DEFINITIONS[state.schedule.currentPhase];

  const startedAtRef = useRef<number>(Date.now());
  const chimePlayedRef = useRef<boolean>(false);

  const [warmupOpen, setWarmupOpen] = useState(false);
  const [warmupChecked, setWarmupChecked] = useState<boolean[]>(() =>
    WARMUP_CHECKLIST.map(() => false),
  );
  const [swappingSlotIndex, setSwappingSlotIndex] = useState<number | null>(
    null,
  );
  const [restTimer, setRestTimer] = useState<RestTimerState | null>(null);

  const [items, setItems] = useState<ActiveExerciseItem[]>(() => {
    if (!template) return [];
    return template.exercises.map((target, slotIndex) => {
      const prev = findPreviousPerformance(
        state.workoutHistory,
        target.exerciseId,
      );
      const defaultReps = prev?.lastReps ?? parseInitialReps(target.reps);
      const defaultWeight = prev?.lastWeightKg ?? 0;

      return {
        slotIndex,
        exerciseId: target.exerciseId,
        targetReps: target.reps,
        restSeconds: target.restSeconds,
        sets: Array.from({ length: target.sets }, (_, idx) => ({
          setNumber: idx + 1,
          weightKg: defaultWeight,
          reps: defaultReps,
          done: false,
        })),
      };
    });
  });

  useEffect(() => {
    if (
      !restTimer ||
      restTimer.paused ||
      restTimer.endAtMs === null ||
      restTimer.remainingSeconds <= 0
    ) {
      return;
    }

    const syncRemaining = () => {
      setRestTimer((prev) => {
        if (
          !prev ||
          prev.paused ||
          prev.endAtMs === null ||
          prev.remainingSeconds <= 0
        ) {
          return prev;
        }
        const nextRemaining = Math.max(
          0,
          Math.ceil((prev.endAtMs - Date.now()) / 1000),
        );
        if (nextRemaining === prev.remainingSeconds) {
          return prev;
        }
        return {
          ...prev,
          remainingSeconds: nextRemaining,
        };
      });
    };

    const intervalId = window.setInterval(syncRemaining, 1000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncRemaining();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    restTimer?.paused,
    restTimer?.endAtMs,
    restTimer !== null,
    restTimer?.remainingSeconds === 0,
    restTimer?.startedToken,
  ]);

  useEffect(() => {
    if (!restTimer) return;
    if (restTimer.remainingSeconds > 0) {
      chimePlayedRef.current = false;
      return;
    }
    if (restTimer.remainingSeconds === 0 && !chimePlayedRef.current) {
      chimePlayedRef.current = true;
      playRestCompleteChime();
    }
  }, [restTimer]);

  const previousByExerciseId = useMemo(() => {
    const map = new Map<string, PreviousPerformance | null>();
    for (const item of items) {
      if (!map.has(item.exerciseId)) {
        map.set(
          item.exerciseId,
          findPreviousPerformance(state.workoutHistory, item.exerciseId),
        );
      }
    }
    return map;
  }, [items, state.workoutHistory]);

  const summary = useMemo(() => {
    let completedSets = 0;
    let totalSets = 0;
    let totalVolumeKg = 0;
    let prCount = 0;

    for (const item of items) {
      const prev = previousByExerciseId.get(item.exerciseId) ?? null;
      let hasPr = false;
      for (const set of item.sets) {
        totalSets += 1;
        if (set.done) {
          completedSets += 1;
          totalVolumeKg +=
            Math.max(0, set.weightKg) * Math.max(0, set.reps);
          if (prev && prev.bestWeightKg > 0 && set.weightKg > prev.bestWeightKg && set.reps > 0) {
            hasPr = true;
          }
        }
      }
      if (hasPr) prCount += 1;
    }

    return {
      completedSets,
      totalSets,
      totalVolumeKg: Math.round(totalVolumeKg),
      prCount,
    };
  }, [items, previousByExerciseId]);

  if (!template) {
    return (
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Không tìm thấy giáo án buổi tập ({templateId}).
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-200 dark:bg-slate-800 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại Lịch tập
        </button>
      </section>
    );
  }

  const handleSwapExercise = (slotIndex: number, nextExerciseId: string) => {
    const prevPerf = findPreviousPerformance(
      state.workoutHistory,
      nextExerciseId,
    );
    setItems((prev) =>
      prev.map((item) => {
        if (item.slotIndex !== slotIndex) return item;
        const nextWeight = prevPerf?.lastWeightKg ?? 0;
        const nextReps =
          prevPerf?.lastReps ?? parseInitialReps(item.targetReps);
        return {
          ...item,
          exerciseId: nextExerciseId,
          sets: item.sets.map((s) => ({
            ...s,
            weightKg: nextWeight,
            reps: nextReps,
            done: false,
          })),
        };
      }),
    );
    setSwappingSlotIndex(null);
  };

  const handleSetFieldChange = (
    slotIndex: number,
    setNumber: number,
    field: 'weightKg' | 'reps',
    rawValue: string,
  ) => {
    const numeric = rawValue === '' ? 0 : Number(rawValue);
    const safeValue = Number.isFinite(numeric) ? Math.max(0, numeric) : 0;

    setItems((prev) =>
      prev.map((item) => {
        if (item.slotIndex !== slotIndex) return item;
        return {
          ...item,
          sets: item.sets.map((set) =>
            set.setNumber === setNumber ? { ...set, [field]: safeValue } : set,
          ),
        };
      }),
    );
  };

  const handleToggleSetDone = (slotIndex: number, setNumber: number) => {
    const targetItem = items.find((item) => item.slotIndex === slotIndex);
    const targetSet = targetItem?.sets.find((s) => s.setNumber === setNumber);
    if (!targetItem || !targetSet) return;

    const nextDone = !targetSet.done;
    if (nextDone) {
      unlockAudio();
      const exercise = EXERCISES_BY_ID[targetItem.exerciseId];
      const duration = targetItem.restSeconds;
      const nowMs = Date.now();
      chimePlayedRef.current = false;
      setRestTimer((prev) => ({
        endAtMs: nowMs + duration * 1000,
        pausedRemainingSeconds: duration,
        remainingSeconds: duration,
        totalSeconds: duration,
        paused: false,
        exerciseName: exercise ? exercise.nameVi : targetItem.exerciseId,
        startedToken: (prev?.startedToken ?? 0) + 1,
      }));
    }

    setItems((prev) =>
      prev.map((item) => {
        if (item.slotIndex !== slotIndex) return item;
        return {
          ...item,
          sets: item.sets.map((set) =>
            set.setNumber === setNumber ? { ...set, done: nextDone } : set,
          ),
        };
      }),
    );
  };

  const handleAddSet = (slotIndex: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.slotIndex !== slotIndex) return item;
        const lastSet = item.sets[item.sets.length - 1];
        return {
          ...item,
          sets: [
            ...item.sets,
            {
              setNumber: item.sets.length + 1,
              weightKg: lastSet ? lastSet.weightKg : 0,
              reps: lastSet ? lastSet.reps : parseInitialReps(item.targetReps),
              done: false,
            },
          ],
        };
      }),
    );
  };

  const handleAdjustTimer = (deltaSeconds: number) => {
    setRestTimer((prev) => {
      if (!prev) return null;
      const nowMs = Date.now();
      if (prev.paused) {
        const nextRemaining = Math.max(
          0,
          prev.pausedRemainingSeconds + deltaSeconds,
        );
        if (nextRemaining > 0) {
          chimePlayedRef.current = false;
        }
        return {
          ...prev,
          pausedRemainingSeconds: nextRemaining,
          remainingSeconds: nextRemaining,
          totalSeconds: Math.max(prev.totalSeconds, nextRemaining),
        };
      }

      const currentRemaining =
        prev.endAtMs !== null
          ? Math.max(0, Math.ceil((prev.endAtMs - nowMs) / 1000))
          : prev.remainingSeconds;
      const nextRemaining = Math.max(0, currentRemaining + deltaSeconds);
      if (nextRemaining > 0) {
        chimePlayedRef.current = false;
      }
      return {
        ...prev,
        endAtMs: nextRemaining > 0 ? nowMs + nextRemaining * 1000 : null,
        pausedRemainingSeconds: nextRemaining,
        remainingSeconds: nextRemaining,
        totalSeconds: Math.max(prev.totalSeconds, nextRemaining),
      };
    });
  };

  const handleToggleTimerPause = () => {
    setRestTimer((prev) => {
      if (!prev) return null;
      if (!prev.paused) {
        const currentRemaining =
          prev.endAtMs !== null
            ? Math.max(0, Math.ceil((prev.endAtMs - Date.now()) / 1000))
            : prev.remainingSeconds;
        return {
          ...prev,
          paused: true,
          endAtMs: null,
          pausedRemainingSeconds: currentRemaining,
          remainingSeconds: currentRemaining,
        };
      }
      const nextRemaining = prev.pausedRemainingSeconds;
      return {
        ...prev,
        paused: false,
        endAtMs: nextRemaining > 0 ? Date.now() + nextRemaining * 1000 : null,
        remainingSeconds: nextRemaining,
      };
    });
  };

  const handleFinishWorkout = () => {
    const durationMinutes = Math.max(
      1,
      Math.round((Date.now() - startedAtRef.current) / 60_000),
    );
    const record: WorkoutRecord = {
      id: createWorkoutRecordId(),
      date: todayStr,
      templateId: template.id,
      title: template.title,
      durationMinutes,
      totalVolumeKg: summary.totalVolumeKg,
      exercises: items.map((item) => {
        const ex = EXERCISES_BY_ID[item.exerciseId];
        return {
          exerciseId: item.exerciseId,
          exerciseName: ex ? ex.nameVi : item.exerciseId,
          sets: item.sets,
        };
      }),
      completedAt: new Date().toISOString(),
    };
    onFinish(record);
  };

  return (
    <div
      className={`space-y-5 ${
        restTimer
          ? 'pb-[calc(11rem+env(safe-area-inset-bottom,0px))]'
          : 'pb-8'
      }`}
    >
      {/* Top Bar */}
      <header className="card-surface relative overflow-hidden p-5 sm:p-6 space-y-4">
        <div
          className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-orange-500 via-amber-400 to-emerald-500"
          aria-hidden={true}
        />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/35 bg-orange-500/15 px-3 py-1 text-xs font-bold text-orange-700 dark:text-orange-300">
              <span
                className="h-2 w-2 rounded-full bg-orange-500 animate-pulse motion-reduce:animate-none"
                aria-hidden={true}
              />
              Buổi tập đang diễn ra • ~{template.estimatedMinutes} phút
            </span>
            <h1 className="font-display text-2xl font-extrabold uppercase tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              {template.title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {template.focus}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden={true} />
            Thoát buổi tập
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-600 dark:text-slate-300">
                Tiến độ buổi tập • Giai đoạn {phaseDef.number}: {phaseDef.repRestNote}
              </span>
              <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                {summary.completedSets}/{summary.totalSets} set
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-orange-500 to-emerald-500 transition-all duration-300"
                style={{
                  width: `${
                    summary.totalSets > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (summary.completedSets / summary.totalSets) * 100,
                          ),
                        )
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
          <div className="card-muted flex items-center gap-2 px-3.5 py-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Tổng tạ
            </span>
            <span className="font-display text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {summary.totalVolumeKg.toLocaleString('vi-VN')} kg
            </span>
          </div>
        </div>
      </header>

      {/* Collapsible Warm-up Checklist */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
        <button
          type="button"
          aria-expanded={warmupOpen}
          onClick={() => setWarmupOpen((prev) => !prev)}
          className="flex w-full min-h-[44px] items-center justify-between px-5 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-amber-500 shrink-0" />
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Khởi động trước buổi tập ({warmupChecked.filter(Boolean).length}/
              {WARMUP_CHECKLIST.length})
            </span>
          </div>
          {warmupOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          )}
        </button>

        {warmupOpen && (
          <div className="border-t border-slate-200 dark:border-slate-800 px-5 py-3 space-y-2">
            {WARMUP_CHECKLIST.map((step, idx) => (
              <label
                key={step}
                className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/50"
              >
                <input
                  type="checkbox"
                  checked={warmupChecked[idx]}
                  onChange={() =>
                    setWarmupChecked((prev) =>
                      prev.map((v, i) => (i === idx ? !v : v)),
                    )
                  }
                  className="h-5 w-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span
                  className={`text-sm ${
                    warmupChecked[idx]
                      ? 'line-through text-slate-400 dark:text-slate-500'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {step}
                </span>
              </label>
            ))}
          </div>
        )}
      </section>

      {/* Exercise Cards */}
      <div className="space-y-4">
        {items.map((item) => {
          const exercise = EXERCISES_BY_ID[item.exerciseId];
          const displayName = exercise
            ? `${exercise.nameVi} (${exercise.nameEn})`
            : item.exerciseId;
          const prevPerf = previousByExerciseId.get(item.exerciseId) ?? null;
          const hasNewPr =
            prevPerf !== null &&
            prevPerf.bestWeightKg > 0 &&
            item.sets.some(
              (s) =>
                s.done && s.weightKg > prevPerf.bestWeightKg && s.reps > 0,
            );
          const isSwapping = swappingSlotIndex === item.slotIndex;
          const alternatives = (exercise?.alternativeIds ?? [])
            .map((id) => EXERCISES_BY_ID[id])
            .filter(Boolean);

          return (
            <section
              key={item.slotIndex}
              data-testid="workout-exercise-card"
              className="card-surface p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-orange-500/15 text-sm font-extrabold text-orange-700 dark:text-orange-400">
                      {String(item.slotIndex + 1).padStart(2, '0')}
                    </span>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {displayName}
                    </h2>
                    {hasNewPr && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                        <Award className="h-3.5 w-3.5" aria-hidden={true} />
                        Kỷ lục mới (PR)
                      </span>
                    )}
                  </div>

                  {exercise && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>Mục tiêu: {item.sets.length} set × {item.targetReps}</span>
                      <span>•</span>
                      <span>Nghỉ {item.restSeconds}s</span>
                      <span>•</span>
                      <span>{exercise.muscles.join(', ')}</span>
                    </div>
                  )}

                  {exercise && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Kỹ thuật: {exercise.cue}
                    </p>
                  )}

                  {prevPerf && (
                    <p className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                      Buổi trước: {prevPerf.lastWeightKg} kg × {prevPerf.lastReps} rep
                      {prevPerf.bestWeightKg > prevPerf.lastWeightKg
                        ? ` (Tốt nhất: ${prevPerf.bestWeightKg} kg)`
                        : ''}
                    </p>
                  )}
                </div>

                {alternatives.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSwappingSlotIndex(isSwapping ? null : item.slotIndex)
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Đổi bài tập
                  </button>
                )}
              </div>

              {/* Inline Swap Picker */}
              {isSwapping && alternatives.length > 0 && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      Chọn bài thay thế tương đương:
                    </p>
                    <button
                      type="button"
                      onClick={() => setSwappingSlotIndex(null)}
                      aria-label="Đóng chọn bài thay thế"
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {alternatives.map((alt) => (
                      <button
                        key={alt.id}
                        type="button"
                        onClick={() =>
                          handleSwapExercise(item.slotIndex, alt.id)
                        }
                        className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:border-emerald-500 hover:bg-emerald-500/10"
                      >
                        {alt.nameVi} ({alt.nameEn})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Set Table */}
              <div className="space-y-2">
                <div className="grid grid-cols-[44px_1fr_1fr_52px] gap-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <span>Set</span>
                  <span>Tạ (kg)</span>
                  <span>Rep</span>
                  <span className="text-center">Xong</span>
                </div>

                {item.sets.map((set) => (
                  <div
                    key={set.setNumber}
                    className={`grid grid-cols-[44px_1fr_1fr_52px] items-center gap-2 rounded-xl p-1.5 transition-colors ${
                      set.done
                        ? 'bg-emerald-500/10 border border-emerald-500/25'
                        : 'bg-slate-50 dark:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <span className="text-center text-sm font-bold tabular-nums text-slate-700 dark:text-slate-200">
                      {set.setNumber}
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      inputMode="decimal"
                      aria-label={`Mức tạ (kg) ${displayName} set ${set.setNumber}`}
                      value={set.weightKg}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) =>
                        handleSetFieldChange(
                          item.slotIndex,
                          set.setNumber,
                          'weightKg',
                          e.target.value,
                        )
                      }
                      className="min-h-[44px] w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      step="1"
                      inputMode="numeric"
                      aria-label={`Số rep ${displayName} set ${set.setNumber}`}
                      value={set.reps}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) =>
                        handleSetFieldChange(
                          item.slotIndex,
                          set.setNumber,
                          'reps',
                          e.target.value,
                        )
                      }
                      className="min-h-[44px] w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-pressed={set.done}
                      aria-label={`Hoàn thành set ${set.setNumber} ${displayName}`}
                      onClick={() =>
                        handleToggleSetDone(item.slotIndex, set.setNumber)
                      }
                      className={`tap-target flex min-h-[44px] w-full items-center justify-center rounded-lg border transition-colors ${
                        set.done
                          ? 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-300 hover:border-emerald-500'
                      }`}
                    >
                      <Check className="h-5 w-5" />
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => handleAddSet(item.slotIndex)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
                >
                  <Plus className="h-4 w-4" />
                  Thêm set
                </button>
              </div>
            </section>
          );
        })}
      </div>

      {/* Live Finish Summary Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Tổng kết buổi tập
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tích các set đã tập xong để tính tổng khối lượng tạ (Volume) và ghi nhận PR.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-1.5 font-semibold tabular-nums text-slate-800 dark:text-slate-100">
              {summary.completedSets}/{summary.totalSets} set
            </span>
            <span className="rounded-xl bg-emerald-500/15 px-3 py-1.5 font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
              {summary.totalVolumeKg.toLocaleString('vi-VN')} kg tổng tạ
            </span>
            {summary.prCount > 0 && (
              <span className="rounded-xl bg-amber-500/15 px-3 py-1.5 font-semibold text-amber-700 dark:text-amber-300">
                {summary.prCount} PR mới
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleFinishWorkout}
          className="btn-success flex w-full min-h-[50px] items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm"
        >
          <Check className="h-5 w-5" aria-hidden={true} />
          Hoàn thành buổi tập
        </button>
      </section>

      {/* Sticky Bottom Rest Countdown Timer */}
      {restTimer && (
        <div
          data-testid="rest-timer-bar"
          role="region"
          aria-label="Đồng hồ nghỉ giữa hiệp"
          className={`fixed inset-x-0 bottom-0 md:left-64 z-40 border-t-2 ${
            restTimer.remainingSeconds === 0
              ? 'border-emerald-500'
              : 'border-orange-500'
          } bg-[#090E1A]/95 text-slate-100 backdrop-blur-xl px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] shadow-[0_-10px_32px_rgba(0,0,0,0.45)]`}
        >
          <div
            className="mx-auto mb-2.5 h-1 max-w-4xl overflow-hidden rounded-full bg-slate-800"
            aria-hidden={true}
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                restTimer.remainingSeconds === 0
                  ? 'bg-emerald-400'
                  : 'bg-orange-500'
              }`}
              style={{
                width: `${
                  restTimer.totalSeconds > 0
                    ? Math.min(
                        100,
                        Math.round(
                          ((restTimer.totalSeconds - restTimer.remainingSeconds) /
                            restTimer.totalSeconds) *
                            100,
                        ),
                      )
                    : 100
                }%`,
              }}
            />
          </div>
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                  restTimer.remainingSeconds === 0
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-orange-500/20 text-orange-400'
                }`}
              >
                <Clock className="h-5 w-5" aria-hidden={true} />
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-400">
                  Nghỉ giữa hiệp • {restTimer.exerciseName}
                </p>
                <p
                  className={`font-display text-4xl font-extrabold tabular-nums leading-none ${
                    restTimer.remainingSeconds === 0
                      ? 'text-emerald-400'
                      : 'text-white'
                  }`}
                >
                  {formatCountdown(restTimer.remainingSeconds)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleAdjustTimer(-15)}
                className="min-h-[44px] cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-100 hover:bg-slate-700 transition-colors"
              >
                -15s
              </button>
              <button
                type="button"
                onClick={() => handleAdjustTimer(15)}
                className="min-h-[44px] cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-100 hover:bg-slate-700 transition-colors"
              >
                +15s
              </button>
              <button
                type="button"
                onClick={handleToggleTimerPause}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/25 transition-colors"
              >
                {restTimer.paused ? (
                  <>
                    <Play className="h-4 w-4" aria-hidden={true} />
                    Tiếp tục
                  </>
                ) : (
                  <>
                    <Pause className="h-4 w-4" aria-hidden={true} />
                    Tạm dừng
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setRestTimer(null)}
                className="btn-energy inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs"
              >
                <SkipForward className="h-4 w-4" aria-hidden={true} />
                Bỏ qua
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
