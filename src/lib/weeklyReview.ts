import type { AppState, NutritionStatus } from '../types/domain';
import { recommendSleepSchedule } from './dailyWellness';
import { addDays, getIsoWeekMonday, parseLocalDate } from './dateUtils';
import {
  evaluateDailyNutrition,
  summarizeDailyNutrition,
  type MacroTargets,
} from './nutritionCalculator';
import { isWeekPaused } from './scheduleEngine';

export type WeeklyPillarKey =
  | 'workout'
  | 'nutrition'
  | 'sleep'
  | 'hydration'
  | 'weight';

export type WeeklyDayBreakdown = {
  date: string;
  weekdayShort: 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'CN';
  isFuture: boolean;
  workedOut: boolean;
  workoutVolumeKg: number;
  loggedNutrition: boolean;
  calories: number;
  proteinG: number;
  nutritionStatus: NutritionStatus | null;
  sleepHours: number | null;
  waterMl: number;
};

export type WeeklyFinding = {
  pillar: WeeklyPillarKey;
  title: string;
  evidence: string;
};

export type WeeklyAdvice = {
  pillar: WeeklyPillarKey;
  title: string;
  action: string;
  evidence: string;
};

export type WeeklyReviewGrade =
  | 'excellent'
  | 'good'
  | 'fair'
  | 'needs_attention'
  | 'paused'
  | 'no_data';

export type WeeklyReviewReport = {
  weekMondayStr: string;
  weekSundayStr: string;
  dateRangeLabel: string;
  isCurrentWeek: boolean;
  isPaused: boolean;
  elapsedDays: number;
  hasData: boolean;
  score: number;
  grade: WeeklyReviewGrade;
  headline: string;
  days: WeeklyDayBreakdown[];
  metrics: {
    workoutsCompleted: number;
    workoutTarget: number;
    totalVolumeKg: number;
    nutritionDaysLogged: number;
    onTargetDays: number;
    lowProteinDays: number;
    underDays: number;
    avgCalories: number;
    avgProteinG: number;
    calorieTarget: number;
    proteinTarget: number;
    avgCaloriePct: number;
    avgProteinPct: number;
    sleepDaysLogged: number;
    avgSleepHours: number | null;
    goodSleepDays: number;
    shortSleepDays: number;
    waterDaysLogged: number;
    avgWaterMl: number;
    waterTargetMl: number;
    hydratedDays: number;
    weightStartKg: number | null;
    weightEndKg: number | null;
    weightDeltaKg: number | null;
  };
  strengths: WeeklyFinding[];
  weaknesses: WeeklyFinding[];
  nextWeekAdvice: WeeklyAdvice[];
};

const WEEKDAY_SHORTS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

function formatDdMm(dateStr: string): string {
  const date = parseLocalDate(dateStr);
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Builds an evidence-backed weekly review analyzing workouts, nutrition, sleep, water, and weight trend. */
export function evaluateWeeklyReview({
  state,
  macroTargets,
  weekMondayStr,
  todayStr,
}: {
  state: AppState;
  macroTargets: MacroTargets;
  weekMondayStr: string;
  todayStr: string;
}): WeeklyReviewReport {
  const monday = getIsoWeekMonday(weekMondayStr);
  const sunday = addDays(monday, 6);
  const currentMonday = getIsoWeekMonday(todayStr);
  const isCurrentWeek = monday === currentMonday;
  const isPaused = isWeekPaused(state.schedule, monday);
  const dateRangeLabel = `${formatDdMm(monday)} – ${formatDdMm(sunday)}`;

  const workoutsByDate = new Map<
    string,
    { count: number; volumeKg: number }
  >();
  for (const record of state.workoutHistory) {
    if (record.date < monday || record.date > sunday) continue;
    const prev = workoutsByDate.get(record.date) ?? { count: 0, volumeKg: 0 };
    workoutsByDate.set(record.date, {
      count: prev.count + 1,
      volumeKg: prev.volumeKg + record.totalVolumeKg,
    });
  }

  const days: WeeklyDayBreakdown[] = [];
  let workoutsCompleted = 0;
  let totalVolumeKg = 0;
  let nutritionDaysLogged = 0;
  let onTargetDays = 0;
  let lowProteinDays = 0;
  let underDays = 0;
  let sumCalories = 0;
  let sumProteinG = 0;
  let sleepDaysLogged = 0;
  let sumSleepHours = 0;
  let goodSleepDays = 0;
  let shortSleepDays = 0;
  let waterDaysLogged = 0;
  let sumWaterMl = 0;
  let hydratedDays = 0;

  const waterTargetMl = Math.max(250, state.profile.waterTargetMl);

  for (let i = 0; i < 7; i += 1) {
    const date = addDays(monday, i);
    const isFuture = date > todayStr;
    const dayWorkout = workoutsByDate.get(date);
    const workedOut = Boolean(dayWorkout && dayWorkout.count > 0);
    const workoutVolumeKg = dayWorkout ? Math.round(dayWorkout.volumeKg) : 0;

    if (dayWorkout) {
      workoutsCompleted += dayWorkout.count;
      totalVolumeKg += workoutVolumeKg;
    }

    const entries = state.nutritionLogsByDate[date] ?? [];
    const loggedNutrition = entries.length > 0;
    let calories = 0;
    let proteinG = 0;
    let nutritionStatus: NutritionStatus | null = null;

    if (loggedNutrition) {
      const totals = summarizeDailyNutrition(entries);
      const evaluation = evaluateDailyNutrition(totals, macroTargets);
      calories = totals.calories;
      proteinG = totals.proteinG;
      nutritionStatus = evaluation.status;

      nutritionDaysLogged += 1;
      sumCalories += calories;
      sumProteinG += proteinG;
      if (evaluation.status === 'on_target') onTargetDays += 1;
      if (evaluation.status === 'low_protein_high_cal') lowProteinDays += 1;
      if (evaluation.status === 'under') underDays += 1;
    }

    const habits = state.dailyHabitsByDate[date];
    const sleepHours = habits?.sleepHours ?? null;
    const waterMl = habits?.waterMl ?? 0;

    if (sleepHours !== null) {
      sleepDaysLogged += 1;
      sumSleepHours += sleepHours;
      if (sleepHours >= 7 && sleepHours <= 9.5) goodSleepDays += 1;
      if (sleepHours < 6) shortSleepDays += 1;
    }

    if (waterMl > 0) {
      waterDaysLogged += 1;
      sumWaterMl += waterMl;
      if (waterMl >= waterTargetMl * 0.9) hydratedDays += 1;
    }

    days.push({
      date,
      weekdayShort: WEEKDAY_SHORTS[i],
      isFuture,
      workedOut,
      workoutVolumeKg,
      loggedNutrition,
      calories,
      proteinG,
      nutritionStatus,
      sleepHours,
      waterMl,
    });
  }

  const elapsedDays = days.filter((d) => !d.isFuture).length;
  const workoutTarget =
    state.schedule.weeklyTargetsByWeek[monday] ??
    (state.schedule.examWeekMode ? 2 : state.schedule.sessionsPerWeek);

  const avgCalories =
    nutritionDaysLogged > 0 ? Math.round(sumCalories / nutritionDaysLogged) : 0;
  const avgProteinG =
    nutritionDaysLogged > 0 ? Math.round(sumProteinG / nutritionDaysLogged) : 0;
  const calorieTarget = Math.max(1, macroTargets.calories);
  const proteinTarget = Math.max(1, macroTargets.proteinG);
  const avgCaloriePct =
    nutritionDaysLogged > 0
      ? Math.round((avgCalories / calorieTarget) * 100)
      : 0;
  const avgProteinPct =
    nutritionDaysLogged > 0
      ? Math.round((avgProteinG / proteinTarget) * 100)
      : 0;
  const avgSleepHours =
    sleepDaysLogged > 0
      ? roundOneDecimal(sumSleepHours / sleepDaysLogged)
      : null;
  const avgWaterMl =
    waterDaysLogged > 0 ? Math.round(sumWaterMl / waterDaysLogged) : 0;

  // Weight delta: compare latest weigh-in inside this week against earliest in week (or last before monday)
  const sortedLogs = [...state.weightLogs].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const logsInWeek = sortedLogs.filter(
    (log) => log.date >= monday && log.date <= sunday,
  );
  const lastLogBeforeWeek = [...sortedLogs]
    .reverse()
    .find((log) => log.date < monday);

  let weightStartKg: number | null = null;
  let weightEndKg: number | null = null;
  let weightDeltaKg: number | null = null;
  if (logsInWeek.length >= 2) {
    weightStartKg = logsInWeek[0].weightKg;
    weightEndKg = logsInWeek[logsInWeek.length - 1].weightKg;
    weightDeltaKg = roundOneDecimal(weightEndKg - weightStartKg);
  } else if (logsInWeek.length === 1) {
    weightEndKg = logsInWeek[0].weightKg;
    if (lastLogBeforeWeek) {
      weightStartKg = lastLogBeforeWeek.weightKg;
      weightDeltaKg = roundOneDecimal(weightEndKg - weightStartKg);
    }
  }

  const hasData =
    workoutsCompleted > 0 ||
    nutritionDaysLogged > 0 ||
    sleepDaysLogged > 0 ||
    waterDaysLogged > 0 ||
    logsInWeek.length > 0;

  const coverageBase = Math.max(1, Math.min(elapsedDays, 5));
  const workoutScore = Math.round(
    Math.min(1, workoutsCompleted / Math.max(1, workoutTarget)) * 30,
  );
  const nutritionScore =
    nutritionDaysLogged === 0
      ? 0
      : Math.round(
          (Math.min(1, avgProteinG / proteinTarget) * 20 +
            Math.max(0, 1 - Math.abs(avgCalories - calorieTarget) / calorieTarget) *
              15) *
            Math.min(1, nutritionDaysLogged / coverageBase),
        );
  const sleepQuality =
    avgSleepHours === null
      ? 0
      : avgSleepHours >= 7 && avgSleepHours <= 9.5
        ? 20
        : avgSleepHours >= 6
          ? 12
          : 5;
  const sleepScore =
    sleepDaysLogged === 0
      ? 0
      : Math.round(sleepQuality * Math.min(1, sleepDaysLogged / coverageBase));
  const waterScore =
    waterDaysLogged === 0
      ? 0
      : Math.round(
          Math.min(1, avgWaterMl / waterTargetMl) *
            15 *
            Math.min(1, waterDaysLogged / coverageBase),
        );

  const score =
    isPaused || !hasData
      ? 0
      : Math.min(100, workoutScore + nutritionScore + sleepScore + waterScore);

  let grade: WeeklyReviewGrade;
  let headline: string;
  if (isPaused) {
    grade = 'paused';
    headline = 'Tuần tạm hoãn — Không tính vào tiến độ';
  } else if (!hasData) {
    grade = 'no_data';
    headline = 'Chưa có dữ liệu tuần này';
  } else if (score >= 85) {
    grade = 'excellent';
    headline = 'Tuần tập & hồi phục xuất sắc';
  } else if (score >= 65) {
    grade = 'good';
    headline = 'Tuần khá ổn — cần chỉnh nhẹ';
  } else if (score >= 40) {
    grade = 'fair';
    headline = 'Đạt một phần — nên siết lại tuần sau';
  } else {
    grade = 'needs_attention';
    headline = 'Tuần chững nhịp — ưu tiên lấy lại đà';
  }

  const sleepSchedule = recommendSleepSchedule({
    wakeTime: state.profile.targetWakeTime,
    isWorkoutDay: true,
    examWeekMode: state.schedule.examWeekMode,
  });

  const strengths: WeeklyFinding[] = [];
  const weaknesses: WeeklyFinding[] = [];
  const nextWeekAdvice: WeeklyAdvice[] = [];

  if (isPaused) {
    nextWeekAdvice.push({
      pillar: 'workout',
      title: 'Nghỉ ngơi thoải mái, sẵn sàng quay lại tuần sau',
      action:
        'Tuần tạm hoãn không làm đứt chuỗi tuần và không trừ vào lộ trình 52 tuần. Khi rảnh lại bạn chỉ cần bấm bỏ tạm hoãn.',
      evidence: 'Tuần tạm hoãn',
    });
  } else if (hasData) {
    // 1. Workout analysis
    if (workoutsCompleted >= workoutTarget) {
      strengths.push({
        pillar: 'workout',
        title: 'Giữ trọn lịch tập tuần',
        evidence: `${workoutsCompleted}/${workoutTarget} buổi • ${totalVolumeKg.toLocaleString('vi-VN')} kg`,
      });
    } else if (workoutsCompleted > 0) {
      const missing = workoutTarget - workoutsCompleted;
      weaknesses.push({
        pillar: 'workout',
        title: 'Chưa đủ số buổi mục tiêu',
        evidence: `Mới hoàn thành ${workoutsCompleted}/${workoutTarget} buổi`,
      });
      nextWeekAdvice.push({
        pillar: 'workout',
        title: `Sắp xếp đủ ${workoutTarget} buổi tuần sau`,
        action: `Tuần rồi hụt ${missing} buổi — thêm lịch vào Google Calendar hoặc bật Chế độ Tuần thi (2 buổi) nếu bận học.`,
        evidence: `${workoutsCompleted}/${workoutTarget} buổi tuần qua`,
      });
    } else {
      weaknesses.push({
        pillar: 'workout',
        title: 'Chưa ghi nhận buổi tập nào',
        evidence: `0/${workoutTarget} buổi trong tuần`,
      });
      nextWeekAdvice.push({
        pillar: 'workout',
        title: 'Mở nhịp lại bằng 2 buổi ngắn',
        action:
          'Ưu tiên hoàn thành ít nhất 2 buổi Full Body ~40 phút để giữ trí nhớ cơ bắp và tạo đà.',
        evidence: `0/${workoutTarget} buổi tuần qua`,
      });
    }

    // 2. Nutrition analysis
    if (nutritionDaysLogged > 0) {
      if (avgProteinPct >= 90 && avgCaloriePct >= 90 && avgCaloriePct <= 112) {
        strengths.push({
          pillar: 'nutrition',
          title: 'Dinh dưỡng bám sát mục tiêu',
          evidence: `TB ${avgCalories}/${calorieTarget} kcal • ${avgProteinG}/${proteinTarget}g đạm (${nutritionDaysLogged} ngày)`,
        });
      } else {
        const proteinGap = Math.max(0, proteinTarget - avgProteinG);
        const calorieGap = Math.max(0, calorieTarget - avgCalories);
        if (avgProteinPct < 88) {
          weaknesses.push({
            pillar: 'nutrition',
            title: 'Thiếu đạm trung bình ngày',
            evidence: `TB ${avgProteinG}/${proteinTarget}g đạm (${avgProteinPct}% • ${lowProteinDays} ngày thừa calo thiếu đạm)`,
          });
          nextWeekAdvice.push({
            pillar: 'nutrition',
            title: `Tăng thêm ~${proteinGap}g đạm mỗi ngày`,
            action:
              'Gài sẵn 1 món phụ cố định (ức gà 100g, whey, sinh tố chuối Whey hoặc 2 trứng luộc) vào khung xế chiều.',
            evidence: `TB ${avgProteinG}/${proteinTarget}g đạm (${nutritionDaysLogged} ngày ghi)`,
          });
        } else {
          strengths.push({
            pillar: 'nutrition',
            title: 'Lượng đạm duy trì tốt',
            evidence: `TB ${avgProteinG}/${proteinTarget}g đạm (${avgProteinPct}%)`,
          });
        }

        if (avgCaloriePct < 88) {
          weaknesses.push({
            pillar: 'nutrition',
            title: 'Nạp hụt calo trung bình',
            evidence: `TB ${avgCalories}/${calorieTarget} kcal (thiếu ~${calorieGap} kcal/ngày)`,
          });
          nextWeekAdvice.push({
            pillar: 'nutrition',
            title: `Bù thêm ~${calorieGap} kcal/ngày bằng món lỏng`,
            action:
              'Dùng kệ Gợi ý bù phần thiếu (sinh tố chuối bơ đậu phộng, sữa tươi + chuối hoặc tăng 0.5 chén cơm mỗi bữa).',
            evidence: `TB ${avgCalories}/${calorieTarget} kcal • ${underDays} ngày thiếu chất`,
          });
        } else if (avgCaloriePct > 112) {
          weaknesses.push({
            pillar: 'nutrition',
            title: 'Calo hơi vượt ngưỡng mục tiêu',
            evidence: `TB ${avgCalories}/${calorieTarget} kcal (+${avgCalories - calorieTarget} kcal/ngày)`,
          });
          nextWeekAdvice.push({
            pillar: 'nutrition',
            title: 'Siết nhẹ tinh bột và món chiên',
            action:
              'Giảm bớt ~0.5 chén cơm hoặc ưu tiên món luộc/áp chảo để giữ Lean Bulk sạch mỡ.',
            evidence: `TB ${avgCalories}/${calorieTarget} kcal (${avgCaloriePct}%)`,
          });
        }
      }
    } else {
      weaknesses.push({
        pillar: 'nutrition',
        title: 'Chưa có nhật ký ăn uống',
        evidence: '0 ngày ghi nhận trong tuần',
      });
      nextWeekAdvice.push({
        pillar: 'nutrition',
        title: 'Ghi tối thiểu 3 bữa mỗi ngày',
        action:
          'Chỉ cần 1 chạm với Cơm nhà (Ghi nhanh) hoặc Sinh tố bù nhanh để app tính đúng lượng thiếu hụt.',
        evidence: '0 ngày ghi ăn tuần qua',
      });
    }

    // 3. Sleep analysis
    if (sleepDaysLogged > 0 && avgSleepHours !== null) {
      if (avgSleepHours >= 7 && shortSleepDays === 0) {
        strengths.push({
          pillar: 'sleep',
          title: 'Ngủ đủ để hồi phục cơ',
          evidence: `TB ${avgSleepHours} giờ/đêm (${goodSleepDays}/${sleepDaysLogged} đêm ≥7h)`,
        });
      } else if (avgSleepHours < 7 || shortSleepDays > 0) {
        weaknesses.push({
          pillar: 'sleep',
          title: 'Giấc ngủ còn thiếu hụt',
          evidence: `TB ${avgSleepHours} giờ/đêm • ${shortSleepDays} đêm dưới 6h`,
        });
        nextWeekAdvice.push({
          pillar: 'sleep',
          title: `Giữ giờ ngủ cố định ${sleepSchedule.idealBedtime}`,
          action: `Ngừng caffeine sau ${sleepSchedule.caffeineCutoff}, thư giãn lúc ${sleepSchedule.windDownTime} để kéo giấc ngủ lên 7.5–8 giờ.`,
          evidence: `TB ${avgSleepHours} giờ (${sleepDaysLogged} đêm ghi)`,
        });
      }
    } else {
      weaknesses.push({
        pillar: 'sleep',
        title: 'Chưa theo dõi giờ ngủ',
        evidence: '0 đêm ghi nhận trong tuần',
      });
      nextWeekAdvice.push({
        pillar: 'sleep',
        title: 'Bấm nhanh giờ ngủ mỗi sáng',
        action: `Chọn 6h/7h/8h ở tab Hôm nay và nhắm lên giường lúc ${sleepSchedule.idealBedtime}.`,
        evidence: '0 đêm ghi ngủ tuần qua',
      });
    }

    // 4. Hydration analysis
    if (waterDaysLogged > 0) {
      if (avgWaterMl >= waterTargetMl * 0.9) {
        strengths.push({
          pillar: 'hydration',
          title: 'Uống nước rất đều',
          evidence: `TB ${avgWaterMl}/${waterTargetMl} ml (${hydratedDays}/${waterDaysLogged} ngày đạt)`,
        });
      } else if (avgWaterMl < waterTargetMl * 0.75) {
        const waterGap = Math.max(0, waterTargetMl - avgWaterMl);
        weaknesses.push({
          pillar: 'hydration',
          title: 'Uống nước chưa đủ chuẩn',
          evidence: `TB ${avgWaterMl}/${waterTargetMl} ml (thiếu ~${waterGap} ml/ngày)`,
        });
        nextWeekAdvice.push({
          pillar: 'hydration',
          title: `Bổ sung thêm ~${waterGap} ml/ngày`,
          action:
            'Mang sẵn bình 500ml–1L lên giảng đường và uống 1 ly lớn trước mỗi buổi tập.',
          evidence: `TB ${avgWaterMl}/${waterTargetMl} ml (${waterDaysLogged} ngày ghi)`,
        });
      }
    }

    // 5. Weight trend analysis (informational insight when logged)
    if (weightDeltaKg !== null && weightEndKg !== null) {
      if (state.profile.goalMode === 'lean_bulk') {
        if (weightDeltaKg >= 0.1 && weightDeltaKg <= 0.6) {
          strengths.push({
            pillar: 'weight',
            title: 'Đà tăng cân Lean Bulk lý tưởng',
            evidence: `${weightDeltaKg > 0 ? '+' : ''}${weightDeltaKg} kg (${weightStartKg} → ${weightEndKg} kg)`,
          });
        } else if (weightDeltaKg < 0) {
          weaknesses.push({
            pillar: 'weight',
            title: 'Cân nặng giảm nhẹ khi đang Bulk',
            evidence: `${weightDeltaKg} kg (${weightStartKg} → ${weightEndKg} kg)`,
          });
          nextWeekAdvice.push({
            pillar: 'weight',
            title: 'Cộng thêm 150–250 kcal mỗi ngày',
            action:
              'Nếu tuần tới cân vẫn đứng hoặc giảm, thêm 1 ly sinh tố chuối bơ đậu phộng hoặc 1 chén cơm.',
            evidence: `Biến động ${weightDeltaKg} kg trong tuần`,
          });
        }
      }
    }

    // Progressive overload reward tip when week is excellent
    if (score >= 85 && nextWeekAdvice.length === 0) {
      nextWeekAdvice.push({
        pillar: 'workout',
        title: 'Tăng nhẹ độ khó tuần tới (Progressive Overload)',
        action:
          'Vì bạn đã giữ kỷ luật rất tốt, hãy thử tăng +1 rep hoặc +2.5 kg ở các bài compound chính khi đúng form.',
        evidence: `${score}/100 điểm • ${workoutsCompleted}/${workoutTarget} buổi • TB ${avgProteinG}g đạm`,
      });
    }
  }

  return {
    weekMondayStr: monday,
    weekSundayStr: sunday,
    dateRangeLabel,
    isCurrentWeek,
    isPaused,
    elapsedDays,
    hasData,
    score,
    grade,
    headline,
    days,
    metrics: {
      workoutsCompleted,
      workoutTarget,
      totalVolumeKg,
      nutritionDaysLogged,
      onTargetDays,
      lowProteinDays,
      underDays,
      avgCalories,
      avgProteinG,
      calorieTarget,
      proteinTarget,
      avgCaloriePct,
      avgProteinPct,
      sleepDaysLogged,
      avgSleepHours,
      goodSleepDays,
      shortSleepDays,
      waterDaysLogged,
      avgWaterMl,
      waterTargetMl,
      hydratedDays,
      weightStartKg,
      weightEndKg,
      weightDeltaKg,
    },
    strengths,
    weaknesses,
    nextWeekAdvice,
  };
}
