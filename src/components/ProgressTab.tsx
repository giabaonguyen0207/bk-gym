import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  History,
  Moon,
  PauseCircle,
  RotateCcw,
  Save,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { useAppState } from '../context/AppStateContext';
import { EXERCISES, EXERCISES_BY_ID, PHASE_DEFINITIONS } from '../data/exercises';
import {
  GOOGLE_CALENDAR_IMPORT_URL,
  isValidTimeHhMm,
} from '../lib/calendarExporter';
import {
  getEffectiveTrainingWeekNumber,
  isWeekPaused,
  shouldSuggestDeload,
} from '../lib/scheduleEngine';
import { exportBackupJson, validateAndParseBackup } from '../lib/storage';
import type {
  AppState,
  GoalMode,
  PhaseNumber,
  WorkoutRecord,
} from '../types/domain';
import { BkCrestIcon } from './BkCrestIcon';
import { WeeklyReviewCard } from './WeeklyReviewCard';
import { WeightChart } from './WeightChart';

const PHASE_NUMBERS: readonly PhaseNumber[] = [1, 2, 3, 4];

const GOAL_MODE_OPTIONS: ReadonlyArray<{
  value: GoalMode;
  label: string;
  desc: string;
}> = [
  {
    value: 'lean_bulk',
    label: 'Lean Bulk (+250 kcal)',
    desc: 'Tăng cơ sạch, hạn chế tích mỡ thừa',
  },
  {
    value: 'maintain',
    label: 'Giữ cân (Maintain)',
    desc: 'Giữ cân nặng ổn định, cải thiện sức mạnh',
  },
  {
    value: 'mini_cut',
    label: 'Mini-Cut (-250 kcal)',
    desc: 'Siết nhẹ mỡ thừa trong 6–8 tuần, giữ đạm cao',
  },
];

const CORE_COMPOUND_IDS: readonly string[] = [
  'barbell_bench_press',
  'barbell_squat',
  'romanian_deadlift',
  'overhead_press',
  'lat_pulldown',
  'barbell_bent_over_row',
];

type CompoundPr = {
  exerciseId: string;
  nameVi: string;
  nameEn: string;
  weightKg: number;
  reps: number;
  date: string;
};

function computeCompoundPrs(workoutHistory: WorkoutRecord[]): Array<{
  exerciseId: string;
  nameVi: string;
  nameEn: string;
  pr: CompoundPr | null;
}> {
  const bestByExerciseId = new Map<string, CompoundPr>();

  for (const record of workoutHistory) {
    for (const ex of record.exercises) {
      const def = EXERCISES_BY_ID[ex.exerciseId];
      if (!def?.isCompound) continue;

      for (const set of ex.sets) {
        if (!set.done) continue;
        if (set.weightKg <= 0 || set.reps <= 0) continue;

        const existing = bestByExerciseId.get(ex.exerciseId);
        const isBetter =
          !existing ||
          set.weightKg > existing.weightKg ||
          (set.weightKg === existing.weightKg && set.reps > existing.reps) ||
          (set.weightKg === existing.weightKg &&
            set.reps === existing.reps &&
            record.date > existing.date);

        if (isBetter) {
          bestByExerciseId.set(ex.exerciseId, {
            exerciseId: ex.exerciseId,
            nameVi: def.nameVi,
            nameEn: def.nameEn,
            weightKg: set.weightKg,
            reps: set.reps,
            date: record.date,
          });
        }
      }
    }
  }

  const orderedIds = [...CORE_COMPOUND_IDS];
  for (const ex of EXERCISES) {
    if (
      ex.isCompound &&
      bestByExerciseId.has(ex.id) &&
      !orderedIds.includes(ex.id)
    ) {
      orderedIds.push(ex.id);
    }
  }

  return orderedIds.map((id) => {
    const def = EXERCISES_BY_ID[id];
    return {
      exerciseId: id,
      nameVi: def?.nameVi ?? id,
      nameEn: def?.nameEn ?? '',
      pr: bestByExerciseId.get(id) ?? null,
    };
  });
}

type NoticeState = {
  tone: 'success' | 'error';
  text: string;
} | null;

function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('Failed to read file'));
    };
    reader.readAsText(file);
  });
}

/** Tab 4 ("Tiến độ"): 4-phase roadmap, weight chart & logger, compound PRs, profile/settings, backup/reset, and 3-step guide. */
export function ProgressTab() {
  const { state, todayStr, macroTargets, actions } = useAppState();
  const { profile, schedule, workoutHistory, weightLogs, uiPreferences } = state;

  const currentWeek = Math.min(
    52,
    getEffectiveTrainingWeekNumber(
      profile.startDate,
      todayStr,
      schedule.pausedWeekMondays,
    ),
  );
  const isCurrentWeekPaused = isWeekPaused(schedule, todayStr);
  const activePhaseDef = PHASE_DEFINITIONS[schedule.currentPhase];
  const deloadSuggested = shouldSuggestDeload(schedule, todayStr);

  // Morning weight logger state
  const [weightDate, setWeightDate] = useState(todayStr);
  const [weightInput, setWeightInput] = useState(
    String(profile.currentWeightKg),
  );
  const [weightError, setWeightError] = useState<string | null>(null);

  // Profile form state
  const [birthYear, setBirthYear] = useState(String(profile.birthYear));
  const [heightCm, setHeightCm] = useState(String(profile.heightCm));
  const [startWeightKg, setStartWeightKg] = useState(
    String(profile.startWeightKg),
  );
  const [targetWeightKg, setTargetWeightKg] = useState(
    String(profile.targetWeightKg),
  );
  const [startDate, setStartDate] = useState(profile.startDate);
  const [waterTargetMl, setWaterTargetMl] = useState(
    String(profile.waterTargetMl),
  );
  const [profileNotice, setProfileNotice] = useState<NoticeState>(null);

  // Manual macro override form state
  const [overrideCalories, setOverrideCalories] = useState(
    String(profile.manualMacroOverride.calories),
  );
  const [overrideProtein, setOverrideProtein] = useState(
    String(profile.manualMacroOverride.proteinG),
  );
  const [overrideCarbs, setOverrideCarbs] = useState(
    String(profile.manualMacroOverride.carbsG),
  );
  const [overrideFat, setOverrideFat] = useState(
    String(profile.manualMacroOverride.fatG),
  );
  const [macroNotice, setMacroNotice] = useState<NoticeState>(null);

  // Default workout hours state
  const [defaultStartTime, setDefaultStartTime] = useState(
    schedule.defaultStartTime,
  );
  const [defaultEndTime, setDefaultEndTime] = useState(schedule.defaultEndTime);
  const [timeNotice, setTimeNotice] = useState<NoticeState>(null);

  // Backup import / reset states
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [pendingBackup, setPendingBackup] = useState<AppState | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmRestartWeekOneOpen, setConfirmRestartWeekOneOpen] =
    useState(false);
  const [clearHistoryOnRestart, setClearHistoryOnRestart] = useState(false);
  const [roadmapNotice, setRoadmapNotice] = useState<NoticeState>(null);
  const backupCancelButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setWeightInput(String(profile.currentWeightKg));
  }, [profile.currentWeightKg]);

  useEffect(() => {
    if (!pendingBackup) return;
    backupCancelButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPendingBackup(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [pendingBackup]);

  // Keep profile form inputs in sync only when their persisted primitive fields change
  useEffect(() => {
    setBirthYear(String(profile.birthYear));
    setHeightCm(String(profile.heightCm));
    setStartWeightKg(String(profile.startWeightKg));
    setTargetWeightKg(String(profile.targetWeightKg));
    setStartDate(profile.startDate);
    setWaterTargetMl(String(profile.waterTargetMl));
  }, [
    profile.birthYear,
    profile.heightCm,
    profile.startWeightKg,
    profile.targetWeightKg,
    profile.startDate,
    profile.waterTargetMl,
  ]);

  // Keep manual macro inputs in sync only when persisted macro override values change
  useEffect(() => {
    setOverrideCalories(String(profile.manualMacroOverride.calories));
    setOverrideProtein(String(profile.manualMacroOverride.proteinG));
    setOverrideCarbs(String(profile.manualMacroOverride.carbsG));
    setOverrideFat(String(profile.manualMacroOverride.fatG));
  }, [
    profile.manualMacroOverride.calories,
    profile.manualMacroOverride.proteinG,
    profile.manualMacroOverride.carbsG,
    profile.manualMacroOverride.fatG,
  ]);

  useEffect(() => {
    setDefaultStartTime(schedule.defaultStartTime);
    setDefaultEndTime(schedule.defaultEndTime);
  }, [schedule.defaultStartTime, schedule.defaultEndTime]);

  const sortedWeightLogsDesc = useMemo(
    () => [...weightLogs].sort((a, b) => b.date.localeCompare(a.date)),
    [weightLogs],
  );

  const sortedWorkoutsDesc = useMemo(
    () =>
      [...workoutHistory].sort((a, b) =>
        b.completedAt.localeCompare(a.completedAt),
      ),
    [workoutHistory],
  );

  const compoundPrs = useMemo(
    () => computeCompoundPrs(workoutHistory),
    [workoutHistory],
  );

  const handleWeightSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const numeric = Number(weightInput);
    if (
      !weightDate ||
      !Number.isFinite(numeric) ||
      numeric < 25 ||
      numeric > 250
    ) {
      setWeightError('Vui lòng nhập cân nặng hợp lệ từ 25 đến 250 kg.');
      return;
    }
    setWeightError(null);
    actions.addWeightLog(weightDate, Math.round(numeric * 10) / 10);
  };

  const handleProfileSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextBirthYear = Number(birthYear);
    const nextHeightCm = Number(heightCm);
    const nextStartWeight = Number(startWeightKg);
    const nextTargetWeight = Number(targetWeightKg);
    const nextWaterTarget = Number(waterTargetMl);

    if (
      !Number.isFinite(nextBirthYear) ||
      nextBirthYear < 1940 ||
      nextBirthYear > 2018 ||
      !Number.isFinite(nextHeightCm) ||
      nextHeightCm < 120 ||
      nextHeightCm > 230 ||
      !Number.isFinite(nextStartWeight) ||
      nextStartWeight < 25 ||
      nextStartWeight > 250 ||
      !Number.isFinite(nextTargetWeight) ||
      nextTargetWeight < 25 ||
      nextTargetWeight > 250 ||
      !Number.isFinite(nextWaterTarget) ||
      nextWaterTarget < 500 ||
      nextWaterTarget > 10000 ||
      !startDate
    ) {
      setProfileNotice({
        tone: 'error',
        text: 'Vui lòng kiểm tra lại thông số hợp lệ trước khi lưu.',
      });
      return;
    }

    actions.updateProfile({
      birthYear: Math.round(nextBirthYear),
      heightCm: Math.round(nextHeightCm),
      startWeightKg: Math.round(nextStartWeight * 10) / 10,
      currentWeightKg:
        weightLogs.length === 0
          ? Math.round(nextStartWeight * 10) / 10
          : profile.currentWeightKg,
      targetWeightKg: Math.round(nextTargetWeight * 10) / 10,
      startDate,
      waterTargetMl: Math.round(nextWaterTarget),
    });
    setProfileNotice({
      tone: 'success',
      text: 'Đã lưu thông tin hồ sơ.',
    });
  };

  const handleSaveManualMacros = () => {
    const rawCalories = overrideCalories.trim();
    const rawProtein = overrideProtein.trim();
    const rawCarbs = overrideCarbs.trim();
    const rawFat = overrideFat.trim();

    const calories = Number(rawCalories);
    const proteinG = Number(rawProtein);
    const carbsG = Number(rawCarbs);
    const fatG = Number(rawFat);

    if (
      !rawCalories ||
      !rawProtein ||
      !rawCarbs ||
      !rawFat ||
      !Number.isFinite(calories) ||
      calories < 800 ||
      calories > 10000 ||
      !Number.isFinite(proteinG) ||
      proteinG < 20 ||
      proteinG > 500 ||
      !Number.isFinite(carbsG) ||
      carbsG < 0 ||
      carbsG > 1500 ||
      !Number.isFinite(fatG) ||
      fatG < 10 ||
      fatG > 400
    ) {
      setMacroNotice({
        tone: 'error',
        text: 'Vui lòng nhập macro hợp lệ (Calo 800–10000, Đạm 20–500g, Carbs 0–1500g, Fat 10–400g).',
      });
      return;
    }

    actions.updateProfile({
      manualMacroOverride: {
        enabled: true,
        calories: Math.round(calories),
        proteinG: Math.round(proteinG),
        carbsG: Math.round(carbsG),
        fatG: Math.round(fatG),
      },
    });
    setMacroNotice({
      tone: 'success',
      text: 'Đã cập nhật mục tiêu Macro thủ công.',
    });
  };

  const handleExportBackup = () => {
    const json = exportBackupJson(state);
    const blob = new Blob([json], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `bk-gym-coach-backup-${todayStr}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  };

  const handleBackupFileSelected = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const inputEl = event.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;

    setImportError(null);
    setImportSuccess(null);

    try {
      const rawText = await readFileAsText(file);
      const result = validateAndParseBackup(rawText);
      if (!result.ok) {
        setImportError(result.error);
        setPendingBackup(null);
        return;
      }
      setPendingBackup(result.state);
    } catch {
      setImportError('Không thể đọc tệp sao lưu đã chọn.');
      setPendingBackup(null);
    } finally {
      try {
        inputEl.value = '';
      } catch {
        // Ignore read-only value reset in synthetic test environments
      }
    }
  };

  const weightSpan = Math.max(
    0.1,
    Math.abs(profile.targetWeightKg - profile.startWeightKg),
  );
  const weightProgressPct = Math.min(
    100,
    Math.max(
      0,
      Math.round(
        ((profile.currentWeightKg - profile.startWeightKg) / weightSpan) *
          100,
      ),
    ),
  );

  return (
    <div className="space-y-6">
      {/* Photographic Transformation Hero */}
      <header className="card-hero animate-enter">
        <img
          src="./images/progress-banner.jpg"
          alt="Khung squat và phấn tạ truyền động lực"
          className="hero-kenburns absolute inset-0 h-full w-full object-cover object-center opacity-80"
        />
        <div className="hero-scrim absolute inset-0" aria-hidden={true} />
        <div className="relative space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="glass-pill border-[#38BDF8]/40 bg-[#1488DB]/25 text-sky-100">
                  <BkCrestIcon className="h-3.5 w-3.5" />
                  Tuần {currentWeek}/52
                </span>
                <span className="glass-pill border-orange-400/40 bg-orange-500/20 text-orange-100">
                  Giai đoạn {schedule.currentPhase}
                </span>
                <span className="glass-pill border-emerald-400/40 bg-emerald-500/20 text-emerald-100">
                  {workoutHistory.length} buổi tập
                </span>
              </div>
              <h1 className="font-display mt-2.5 text-3xl font-extrabold uppercase leading-none tracking-tight text-white sm:text-4xl">
                Tiến độ
              </h1>
              <p className="mt-1 text-xs sm:text-sm font-medium text-slate-200/90">
                {activePhaseDef.title}
              </p>
            </div>
            <div className="rounded-xl border border-orange-400/40 bg-slate-950/60 backdrop-blur-md px-3.5 py-2 text-xs font-bold text-orange-200 tabular-nums">
              {profile.currentWeightKg} kg → {profile.targetWeightKg} kg
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-200 tabular-nums">
              <span>Bắt đầu: {profile.startWeightKg} kg</span>
              <span>{weightProgressPct}% chặng đường</span>
              <span>Đích: {profile.targetWeightKg} kg</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="progress-shimmer h-full rounded-full bg-gradient-to-r from-[#1488DB] via-orange-400 to-emerald-400 transition-all duration-700 ease-out"
                style={{ width: `${Math.max(4, weightProgressPct)}%` }}
              />
            </div>
          </div>
        </div>
      </header>

      {/* Deload Suggestion Banner */}
      {deloadSuggested && (
        <section
          role="region"
          aria-label="Gợi ý tuần Deload"
          className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden={true}
              />
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Gợi ý tuần Deload phục hồi
                </h2>
                <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                  Bạn đã tập liên tục nhiều tuần ở Giai đoạn{' '}
                  {schedule.currentPhase}. Hãy giảm 20–30% mức tạ và giữ 2–3 rep
                  dự trữ trong tuần này để khớp và hệ thần kinh hồi phục.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => actions.markDeloadCompleted()}
              className="min-h-[44px] shrink-0 cursor-pointer rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors"
            >
              Đã hoàn thành tuần Deload
            </button>
          </div>
        </section>
      )}

      {/* Evidence-backed Weekly Review */}
      <div className="animate-enter stagger-1">
        <WeeklyReviewCard />
      </div>

      {/* Roadmap Controls: Pause Busy Week & Restart from Week 1 */}
      <section
        data-testid="roadmap-controls"
        className="card-surface animate-enter stagger-1 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Quản lý nhịp lộ trình
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tạm hoãn tuần bận / đi chơi hoặc bắt đầu lại từ Tuần 1 bất cứ lúc nào.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={isCurrentWeekPaused}
              onClick={() => actions.togglePausedWeek(todayStr)}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                isCurrentWeekPaused
                  ? 'border-[#1488DB] bg-[#1488DB]/20 text-[#030391] dark:text-[#38BDF8]'
                  : 'border-[#1488DB]/40 bg-[#1488DB]/10 text-[#030391] dark:text-[#38BDF8] hover:bg-[#1488DB]/20'
              }`}
            >
              <PauseCircle className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {isCurrentWeekPaused
                  ? 'Hủy tạm hoãn tuần này'
                  : 'Tạm hoãn tuần hiện tại'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmRestartWeekOneOpen((prev) => !prev);
                setRoadmapNotice(null);
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 transition-colors"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>Bắt đầu lại từ Tuần 1</span>
            </button>
          </div>
        </div>

        {(schedule.pausedWeekMondays ?? []).length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 dark:border-slate-800 pt-3">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Tuần đã tạm hoãn:
            </span>
            {(schedule.pausedWeekMondays ?? []).map((monday) => (
              <span
                key={monday}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#1488DB]/35 bg-[#1488DB]/12 pl-3 pr-1.5 py-1 text-xs font-bold tabular-nums text-[#030391] dark:text-[#38BDF8]"
              >
                <span>
                  {monday.slice(8, 10)}/{monday.slice(5, 7)}
                </span>
                <button
                  type="button"
                  aria-label={`Bỏ tạm hoãn tuần ${monday}`}
                  onClick={() => actions.togglePausedWeek(monday)}
                  className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-[#1488DB]/25 transition-colors"
                >
                  <X className="h-3.5 w-3.5" aria-hidden={true} />
                </button>
              </span>
            ))}
          </div>
        )}

        {confirmRestartWeekOneOpen && (
          <div className="animate-enter space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Đặt lại ngày hôm nay ({todayStr}) thành <strong>Tuần 1/52</strong>,
              Giai đoạn 1 và xóa danh sách tuần tạm hoãn.
            </p>
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={clearHistoryOnRestart}
                onChange={(e) => setClearHistoryOnRestart(e.target.checked)}
                className="h-4.5 w-4.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
              />
              <span>
                Xóa luôn lịch sử tập, ăn uống &amp; cân nặng cũ (không chọn thì
                giữ nguyên toàn bộ lịch sử)
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  actions.restartFromWeekOne({
                    clearHistory: clearHistoryOnRestart,
                  });
                  setConfirmRestartWeekOneOpen(false);
                  setClearHistoryOnRestart(false);
                  setRoadmapNotice({
                    tone: 'success',
                    text: 'Đã đặt lại lộ trình về Tuần 1 (tính từ hôm nay).',
                  });
                }}
                className="btn-energy min-h-[44px] rounded-xl px-4 py-2 text-xs"
              >
                Xác nhận về Tuần 1 hôm nay
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmRestartWeekOneOpen(false);
                  setClearHistoryOnRestart(false);
                }}
                className="min-h-[44px] cursor-pointer rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Hủy
              </button>
            </div>
          </div>
        )}

        {roadmapNotice && (
          <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {roadmapNotice.text}
          </p>
        )}
      </section>

      {/* 4-Phase Roadmap & Goal Mode */}
      <section className="card-surface animate-enter stagger-2 p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
            Lộ trình 4 giai đoạn (52 tuần)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Chuyển giai đoạn khi bạn sẵn sàng tăng khối lượng tập hoặc điều
            chỉnh lịch học.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {PHASE_NUMBERS.map((num) => {
            const phase = PHASE_DEFINITIONS[num];
            const isActive = schedule.currentPhase === num;
            return (
              <article
                key={num}
                className={`rounded-xl border p-4 space-y-2.5 transition-all duration-150 ${
                  isActive
                    ? 'border-orange-500/60 bg-orange-500/10 shadow-xs'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1424]/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p
                      className={`text-xs font-bold ${
                        isActive
                          ? 'text-orange-700 dark:text-orange-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      Tuần {phase.weekRange[0]}–{phase.weekRange[1]} •{' '}
                      {phase.defaultSessions} buổi/tuần
                    </p>
                    <h3 className="font-display mt-0.5 text-lg font-extrabold text-slate-900 dark:text-white">
                      Giai đoạn {num}: {phase.title}
                    </h3>
                  </div>
                  {isActive && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-orange-500 px-2.5 py-0.5 text-[11px] font-bold text-slate-950">
                      <CheckCircle2 className="h-3 w-3" aria-hidden={true} />
                      Đang áp dụng
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {phase.repRestNote}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {phase.intensityNote}
                </p>

                <button
                  type="button"
                  disabled={isActive}
                  aria-pressed={isActive}
                  onClick={() => {
                    if (!isActive) {
                      actions.setPhase(num, true);
                    }
                  }}
                  className={`min-h-[44px] w-full rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                    isActive
                      ? 'border-orange-500 bg-orange-500 text-slate-950 cursor-default'
                      : 'cursor-pointer border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-orange-500 hover:text-orange-600 dark:hover:text-orange-400'
                  }`}
                >
                  {isActive
                    ? `Đang ở giai đoạn ${num}`
                    : `Áp dụng giai đoạn ${num}`}
                </button>
              </article>
            );
          })}
        </div>

        {/* Goal Mode Selector & Recalculated Targets */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Chế độ mục tiêu (Goal Mode)
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {profile.manualMacroOverride.enabled
                ? 'Đang dùng Macro thủ công'
                : 'Tự tính theo cân nặng & số buổi tập'}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            {GOAL_MODE_OPTIONS.map((opt) => {
              const active = profile.goalMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => actions.updateProfile({ goalMode: opt.value })}
                  className={`min-h-[48px] cursor-pointer rounded-xl border p-3 text-left transition-all duration-150 ${
                    active
                      ? 'border-orange-500 bg-orange-500/15 text-orange-800 dark:text-orange-200 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1424]/70 text-slate-700 dark:text-slate-200 hover:border-orange-500/40 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p className="mt-0.5 text-[11px] opacity-80">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="card-muted grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5">
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Calo mục tiêu
              </p>
              <p
                data-testid="progress-target-calories"
                className="font-display text-2xl font-extrabold tabular-nums text-orange-600 dark:text-orange-400"
              >
                {macroTargets.calories} kcal
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {profile.manualMacroOverride.enabled
                  ? 'Đạm (thủ công)'
                  : 'Đạm (1.9g/kg)'}
              </p>
              <p
                data-testid="progress-target-protein"
                className="font-display text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400"
              >
                {macroTargets.proteinG}g
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Tinh bột (Carbs)
              </p>
              <p className="font-display text-2xl font-extrabold tabular-nums text-sky-600 dark:text-sky-400">
                {macroTargets.carbsG}g
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Chất béo (Fat)
              </p>
              <p className="font-display text-2xl font-extrabold tabular-nums text-violet-600 dark:text-violet-400">
                {macroTargets.fatG}g
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Morning Weight Logger & SVG Chart */}
      <section className="card-surface p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
            Theo dõi cân nặng buổi sáng
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cân vào buổi sáng sau khi đi vệ sinh, trước khi ăn uống để số liệu
            ổn định nhất.
          </p>
        </div>

        <form
          onSubmit={handleWeightSubmit}
          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end"
        >
          <label className="space-y-1">
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Ngày cân
            </span>
            <input
              type="date"
              aria-label="Ngày cân"
              value={weightDate}
              onChange={(e) => setWeightDate(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Cân nặng (kg)
            </span>
            <input
              type="number"
              step="0.1"
              min={25}
              max={250}
              inputMode="decimal"
              aria-label="Cân nặng (kg)"
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
            />
          </label>

          <button
            type="submit"
            className="btn-energy min-h-[44px] rounded-xl px-5 py-2 text-sm"
          >
            Lưu cân nặng
          </button>
        </form>

        {weightError && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {weightError}
          </p>
        )}

        <WeightChart
          weightLogs={weightLogs}
          startDate={profile.startDate}
          startWeightKg={profile.startWeightKg}
          targetWeightKg={profile.targetWeightKg}
        />

        {sortedWeightLogsDesc.length > 0 && (
          <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Lịch sử cân nặng đã ghi ({sortedWeightLogsDesc.length})
            </h3>
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
              {sortedWeightLogsDesc.map((log) => (
                <li
                  key={log.date}
                  className="flex items-center justify-between gap-3 px-3.5 py-2 text-sm"
                >
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {log.date}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {log.weightKg} kg
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Xóa cân nặng ngày ${log.date}`}
                    onClick={() => actions.deleteWeightLog(log.date)}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Main Compound PRs & Workout History */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div
          data-testid="compound-pr-section"
          className="card-surface p-5 space-y-3"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Award className="h-4.5 w-4.5" aria-hidden={true} />
            </div>
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Kỷ lục bài đa khớp (PR)
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tính từ các hiệp bạn đã đánh dấu hoàn thành khi tập.
          </p>

          <div className="grid gap-2 sm:grid-cols-2">
            {compoundPrs.map((item) => (
              <div
                key={item.exerciseId}
                className="card-muted flex items-center justify-between gap-2.5 px-3.5 py-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {item.nameVi}
                    {item.nameEn ? ` (${item.nameEn})` : ''}
                  </p>
                </div>
                {item.pr ? (
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="font-display text-base font-extrabold text-emerald-600 dark:text-emerald-400 leading-tight">
                      {item.pr.weightKg} kg × {item.pr.reps} rep
                    </p>
                    <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {item.pr.date}
                    </p>
                  </div>
                ) : (
                  <span className="shrink-0 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    Chưa có
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-emerald-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Lịch sử buổi tập ({sortedWorkoutsDesc.length})
            </h2>
          </div>

          {sortedWorkoutsDesc.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-xs text-slate-500 dark:text-slate-400">
              Chưa có buổi tập nào được lưu. Hãy hoàn thành buổi tập đầu tiên ở
              tab Lịch &amp; Tập.
            </p>
          ) : (
            <ul className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {sortedWorkoutsDesc.map((record) => {
                let doneSets = 0;
                let totalSets = 0;
                for (const ex of record.exercises) {
                  for (const s of ex.sets) {
                    totalSets += 1;
                    if (s.done) doneSets += 1;
                  }
                }
                return (
                  <li
                    key={record.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {record.title}
                      </p>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {record.date}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {doneSets}/{totalSets} set hoàn thành •{' '}
                      {record.durationMinutes} phút •{' '}
                      {record.totalVolumeKg.toLocaleString('vi-VN')} kg tổng tạ
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Profile & Settings */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Hồ sơ cá nhân &amp; Cài đặt
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dùng để tính nhu cầu năng lượng, mục tiêu cân nặng và đồng bộ giao
              diện.
            </p>
          </div>

          {/* Theme Toggle */}
          <div
            role="group"
            aria-label="Chế độ giao diện"
            className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#0D1424] p-1"
          >
            <button
              type="button"
              aria-pressed={uiPreferences.theme === 'dark'}
              onClick={() => actions.setTheme('dark')}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all duration-150 ${
                uiPreferences.theme === 'dark'
                  ? 'bg-orange-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5" aria-hidden={true} />
              Tối (Dark)
            </button>
            <button
              type="button"
              aria-pressed={uiPreferences.theme === 'light'}
              onClick={() => actions.setTheme('light')}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all duration-150 ${
                uiPreferences.theme === 'light'
                  ? 'bg-orange-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5" aria-hidden={true} />
              Sáng (Light)
            </button>
          </div>
        </div>

        <form onSubmit={handleProfileSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Năm sinh
              </span>
              <input
                type="number"
                aria-label="Năm sinh"
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Chiều cao (cm)
              </span>
              <input
                type="number"
                aria-label="Chiều cao (cm)"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Cân nặng ban đầu (kg)
              </span>
              <input
                type="number"
                step="0.1"
                aria-label="Cân nặng ban đầu (kg)"
                value={startWeightKg}
                onChange={(e) => setStartWeightKg(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Cân nặng mục tiêu (kg)
              </span>
              <input
                type="number"
                step="0.1"
                aria-label="Cân nặng mục tiêu (kg)"
                value={targetWeightKg}
                onChange={(e) => setTargetWeightKg(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Ngày bắt đầu lộ trình
              </span>
              <input
                type="date"
                aria-label="Ngày bắt đầu lộ trình"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Mục tiêu nước uống (ml/ngày)
              </span>
              <input
                type="number"
                step={50}
                aria-label="Mục tiêu nước uống (ml/ngày)"
                value={waterTargetMl}
                onChange={(e) => setWaterTargetMl(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors"
            >
              <Save className="h-4 w-4" />
              Lưu hồ sơ
            </button>
            {profileNotice && (
              <span
                role={profileNotice.tone === 'error' ? 'alert' : undefined}
                className={`text-xs font-medium ${
                  profileNotice.tone === 'error'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {profileNotice.text}
              </span>
            )}
          </div>
        </form>

        {/* Manual Macro Override */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <span
                id="manual-macro-label"
                className="block text-sm font-semibold text-slate-900 dark:text-white"
              >
                Tự chỉnh Macro thủ công
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Ghi đè mức Calo, Đạm, Carbs, Fat thay vì tự tính tự động.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={profile.manualMacroOverride.enabled}
              aria-labelledby="manual-macro-label"
              onClick={() =>
                actions.updateProfile({
                  manualMacroOverride: {
                    ...profile.manualMacroOverride,
                    enabled: !profile.manualMacroOverride.enabled,
                  },
                })
              }
              className={`relative inline-flex min-h-[44px] w-16 shrink-0 items-center rounded-full px-1 transition-colors ${
                profile.manualMacroOverride.enabled
                  ? 'bg-emerald-600 justify-end'
                  : 'bg-slate-300 dark:bg-slate-700 justify-start'
              }`}
            >
              <span className="h-7 w-7 rounded-full bg-white shadow-sm" />
            </button>
          </div>

          {profile.manualMacroOverride.enabled && (
            <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Calo mục tiêu (kcal)
                  </span>
                  <input
                    type="number"
                    aria-label="Calo mục tiêu (kcal)"
                    value={overrideCalories}
                    onChange={(e) => setOverrideCalories(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Đạm mục tiêu (g)
                  </span>
                  <input
                    type="number"
                    aria-label="Đạm mục tiêu (g)"
                    value={overrideProtein}
                    onChange={(e) => setOverrideProtein(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Tinh bột mục tiêu (g)
                  </span>
                  <input
                    type="number"
                    aria-label="Tinh bột mục tiêu (g)"
                    value={overrideCarbs}
                    onChange={(e) => setOverrideCarbs(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Chất béo mục tiêu (g)
                  </span>
                  <input
                    type="number"
                    aria-label="Chất béo mục tiêu (g)"
                    value={overrideFat}
                    onChange={(e) => setOverrideFat(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleSaveManualMacros}
                  className="min-h-[44px] rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
                >
                  Lưu Macro thủ công
                </button>
                {macroNotice && (
                  <span
                    role={macroNotice.tone === 'error' ? 'alert' : undefined}
                    className={`text-xs font-medium ${
                      macroNotice.tone === 'error'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {macroNotice.text}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Default Workout Hours */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Khung giờ tập mặc định
          </h3>
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[130px] flex-1 space-y-1">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Giờ bắt đầu
              </span>
              <input
                type="time"
                aria-label="Giờ bắt đầu mặc định (Tiến độ)"
                value={defaultStartTime}
                onChange={(e) => setDefaultStartTime(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="min-w-[130px] flex-1 space-y-1">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Giờ kết thúc
              </span>
              <input
                type="time"
                aria-label="Giờ kết thúc mặc định (Tiến độ)"
                value={defaultEndTime}
                onChange={(e) => setDefaultEndTime(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                const start = defaultStartTime.trim();
                const end = defaultEndTime.trim();
                if (!isValidTimeHhMm(start) || !isValidTimeHhMm(end) || start >= end) {
                  setTimeNotice({
                    tone: 'error',
                    text: 'Khung giờ không hợp lệ. Giờ kết thúc phải sau giờ bắt đầu.',
                  });
                  return;
                }
                actions.applyTimeToAllSlots(start, end);
                setTimeNotice({
                  tone: 'success',
                  text: 'Đã áp dụng khung giờ cho tất cả các buổi tập.',
                });
              }}
              className="min-h-[44px] rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors"
            >
              Áp dụng khung giờ cho lịch tuần
            </button>
          </div>
          {timeNotice && (
            <p
              role={timeNotice.tone === 'error' ? 'alert' : undefined}
              className={`text-xs font-medium ${
                timeNotice.tone === 'error'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {timeNotice.text}
            </p>
          )}
        </div>
      </section>

      {/* Backup, Import & Reset */}
      <section className="card-surface p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
            Sao lưu, Khôi phục &amp; Đặt lại dữ liệu
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Toàn bộ dữ liệu nằm trên trình duyệt máy bạn. Hãy xuất tệp{' '}
            <code>.json</code> định kỳ hoặc khi đổi giữa PC và iPhone.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="btn-success inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-sm"
          >
            <Download className="h-4 w-4" aria-hidden={true} />
            Xuất dữ liệu sao lưu (.json)
          </button>

          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:border-orange-500/40 hover:bg-slate-100 dark:hover:bg-slate-700 focus-within:ring-2 focus-within:ring-orange-500 focus-within:ring-offset-2 dark:focus-within:ring-offset-slate-900 transition-colors">
            <Upload className="h-4 w-4" aria-hidden={true} />
            <span>Nhập dữ liệu sao lưu JSON</span>
            <input
              id="backup-file-input"
              type="file"
              accept=".json,application/json"
              aria-label="Nhập dữ liệu sao lưu JSON"
              onChange={(e) => void handleBackupFileSelected(e)}
              className="sr-only"
            />
          </label>
        </div>

        {importError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300"
          >
            {importError}
          </div>
        )}

        {importSuccess && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {importSuccess}
          </div>
        )}

        {/* Confirmation Dialog before applying valid backup */}
        {pendingBackup && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setPendingBackup(null);
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="import-confirm-title"
              className="w-full max-w-md rounded-2xl border border-amber-500/50 bg-white dark:bg-slate-900 p-5 shadow-xl space-y-4"
            >
              <h3
                id="import-confirm-title"
                className="text-sm font-bold text-slate-900 dark:text-white"
              >
                Xác nhận khôi phục dữ liệu từ bản sao lưu
              </h3>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                Tệp sao lưu hợp lệ gồm {pendingBackup.workoutHistory.length} buổi
                tập và {pendingBackup.weightLogs.length} lần ghi cân nặng (mục
                tiêu {pendingBackup.profile.targetWeightKg} kg). Khôi phục sẽ ghi
                đè dữ liệu hiện tại trên thiết bị này.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    actions.importBackup(pendingBackup);
                    setPendingBackup(null);
                    setImportSuccess('Đã khôi phục dữ liệu từ bản sao lưu.');
                  }}
                  className="min-h-[44px] rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
                >
                  Xác nhận khôi phục
                </button>
                <button
                  ref={backupCancelButtonRef}
                  type="button"
                  onClick={() => setPendingBackup(null)}
                  className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Hủy
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2-Step Reset */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
          {!confirmResetOpen ? (
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
              Khôi phục dữ liệu mặc định
            </button>
          ) : (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-3">
              <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                Bạn chắc chắn muốn xóa toàn bộ lịch sử tập, nhật ký ăn uống và
                cân nặng để đưa ứng dụng về trạng thái ban đầu?
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    actions.resetAllData();
                    setConfirmResetOpen(false);
                    setPendingBackup(null);
                    setImportError(null);
                    setImportSuccess(null);
                    setWeightError(null);
                    setProfileNotice(null);
                    setMacroNotice(null);
                    setTimeNotice(null);
                  }}
                  className="min-h-[44px] rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition-colors"
                >
                  Xác nhận đặt lại mặc định
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Hủy
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3-Step Quick Guide */}
      <section
        data-testid="quick-guide-section"
        className="card-surface p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-400">
            <Smartphone className="h-4.5 w-4.5" aria-hidden={true} />
          </div>
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
            Hướng dẫn nhanh 3 bước cho iPhone &amp; Google Calendar
          </h2>
        </div>

        <ol className="grid gap-3 md:grid-cols-3">
          <li className="card-muted p-4 space-y-1.5">
            <p className="text-xs font-bold text-orange-600 dark:text-orange-400">
              Bước 1 • Cài lên Màn hình chính iPhone
            </p>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Mở trang này bằng trình duyệt <strong>Safari</strong> trên iPhone
              → bấm nút <strong>Chia sẻ (Share)</strong> → chọn{' '}
              <strong>Thêm vào MH chính (Add to Home Screen)</strong> để dùng
              như app gốc và hoạt động offline tại phòng gym.
            </p>
          </li>

          <li className="card-muted p-4 space-y-1.5">
            <p className="text-xs font-bold text-orange-600 dark:text-orange-400">
              Bước 2 • Đồng bộ Google Calendar
            </p>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Ở tab <strong>Lịch &amp; Tập</strong>, tải file <code>.ics</code>.
              Mở{' '}
              <a
                href={GOOGLE_CALENDAR_IMPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-emerald-600 dark:text-emerald-400 underline"
              >
                Google Calendar
              </a>
              , tạo lịch phụ riêng tên <strong>Tập Gym</strong> rồi nhập file{' '}
              <code>.ics</code> vào để không bị lẫn với lịch học Bách Khoa và
              nhận nhắc trước 30 &amp; 10 phút.
            </p>
          </li>

          <li className="card-muted p-4 space-y-1.5">
            <p className="text-xs font-bold text-orange-600 dark:text-orange-400">
              Bước 3 • Chuyển dữ liệu PC ↔ iPhone
            </p>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Trên máy cũ bấm <strong>Xuất dữ liệu sao lưu (.json)</strong> và
              gửi file qua AirDrop / Zalo / Drive. Trên máy mới vào mục{' '}
              <strong>Nhập dữ liệu sao lưu JSON</strong> ngay phía trên để đồng
              bộ toàn bộ nhật ký.
            </p>
          </li>
        </ol>
      </section>
    </div>
  );
}
