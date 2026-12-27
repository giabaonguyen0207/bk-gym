import type {
  DailyHabits,
  FoodItem,
} from '../types/domain';
import type {
  DailyTotals,
  MacroTargets,
  NutritionEvaluation,
} from './nutritionCalculator';

const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const MINUTES_PER_DAY = 1440;

export const DEFAULT_TARGET_WAKE_TIME = '06:30';

export type SleepScheduleInput = {
  wakeTime?: string;
  isWorkoutDay: boolean;
  workoutEndTime?: string | null;
  examWeekMode: boolean;
};

export type SleepRecommendation = {
  wakeTime: string;
  targetSleepHours: number;
  minSleepHours: number;
  idealBedtime: string;
  latestBedtime: string;
  windDownTime: string;
  caffeineCutoff: string;
  advice: string;
  lateWorkoutNote: string | null;
};

export type EndOfDayInput = {
  nutritionEvaluation: NutritionEvaluation;
  totals: DailyTotals;
  targets: MacroTargets;
  habits: DailyHabits;
  waterTargetMl: number;
  isWorkoutDay: boolean;
  workoutCompleted: boolean;
  sleepSchedule: SleepRecommendation;
};

export type EndOfDayPillarStatus = 'pass' | 'partial' | 'miss';
export type EndOfDayPillarId = 'nutrition' | 'sleep' | 'hydration' | 'workout';

export type EndOfDayPillar = {
  id: EndOfDayPillarId;
  title: string;
  status: EndOfDayPillarStatus;
  score: number;
  maxScore: number;
  summary: string;
  actionTip: string | null;
};

export type EndOfDayGrade = 'excellent' | 'good' | 'fair' | 'needs_attention';

export type EndOfDayEvaluation = {
  score: number;
  passedCount: number;
  totalPillars: 4;
  grade: EndOfDayGrade;
  headline: string;
  pillars: EndOfDayPillar[];
  highlights: string[];
  actionItems: string[];
};

/** Returns true when value is a strict 24-hour HH:mm string. */
export function isValidTimeHhMm(value: unknown): value is string {
  return typeof value === 'string' && TIME_HH_MM_REGEX.test(value);
}

function parseMinutesFromMidnight(timeHhMm: string): number {
  const [hoursStr, minutesStr] = timeHhMm.split(':');
  return Number(hoursStr) * 60 + Number(minutesStr);
}

function formatMinutesAsHhMm(totalMinutes: number): string {
  const normalized =
    ((totalMinutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function subtractMinutes(timeHhMm: string, deltaMinutes: number): string {
  return formatMinutesAsHhMm(parseMinutesFromMidnight(timeHhMm) - deltaMinutes);
}

/** Computes recommended bedtime, wind-down, latest bedtime, and caffeine cutoff from target wake time. */
export function recommendSleepSchedule(
  input: SleepScheduleInput,
): SleepRecommendation {
  const wakeTime = isValidTimeHhMm(input.wakeTime)
    ? input.wakeTime
    : DEFAULT_TARGET_WAKE_TIME;
  const targetSleepHours = input.examWeekMode ? 7.5 : 8;
  const minSleepHours = input.examWeekMode ? 7 : 7.5;

  const idealBedtime = subtractMinutes(wakeTime, targetSleepHours * 60);
  const latestBedtime = subtractMinutes(wakeTime, minSleepHours * 60);
  const windDownTime = subtractMinutes(idealBedtime, 30);
  const caffeineCutoff = subtractMinutes(idealBedtime, 480);

  let lateWorkoutNote: string | null = null;
  if (input.isWorkoutDay && isValidTimeHhMm(input.workoutEndTime)) {
    const idealMin = parseMinutesFromMidnight(idealBedtime);
    const endMin = parseMinutesFromMidnight(input.workoutEndTime);
    const dist =
      (idealMin - endMin + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    if (dist <= 120 || dist >= 1320) {
      lateWorkoutNote =
        'Buổi tập kết thúc khá sát giờ ngủ — tắm nước ấm, giãn cơ nhẹ và ăn dễ tiêu để hạ nhịp tim trước khi lên giường.';
    }
  }

  let advice: string;
  if (input.examWeekMode) {
    advice =
      'Tuần thi: cố giữ tối thiểu 7–7.5 tiếng, tránh thức khuya quá 23:30 để não ghi nhớ bài và giữ cơ.';
  } else if (input.isWorkoutDay) {
    advice =
      'Ngày tập gym: ngủ đủ 8 tiếng giúp tối ưu tổng hợp cơ bắp và hồi phục hệ thần kinh.';
  } else {
    advice =
      'Hôm nay nghỉ tập: giữ giờ đi ngủ cố định như ngày tập để đồng hồ sinh học ổn định.';
  }

  return {
    wakeTime,
    targetSleepHours,
    minSleepHours,
    idealBedtime,
    latestBedtime,
    windDownTime,
    caffeineCutoff,
    advice,
    lateWorkoutNote,
  };
}

/** Evaluates full-day adherence across nutrition, sleep, hydration, and workout/recovery. */
export function evaluateEndOfDay(input: EndOfDayInput): EndOfDayEvaluation {
  const {
    nutritionEvaluation,
    totals,
    targets,
    habits,
    waterTargetMl,
    isWorkoutDay,
    workoutCompleted,
    sleepSchedule,
  } = input;

  let nutritionPillar: EndOfDayPillar;
  if (nutritionEvaluation.status === 'on_target') {
    nutritionPillar = {
      id: 'nutrition',
      title: 'Ăn uống',
      status: 'pass',
      score: 35,
      maxScore: 35,
      summary: `Đạt mục tiêu: ${totals.calories}/${targets.calories} kcal • ${totals.proteinG}/${targets.proteinG}g đạm.`,
      actionTip: null,
    };
  } else if (nutritionEvaluation.status === 'low_protein_high_cal') {
    nutritionPillar = {
      id: 'nutrition',
      title: 'Ăn uống',
      status: 'partial',
      score: 20,
      maxScore: 35,
      summary: `Calo đạt (${totals.calories} kcal) nhưng đạm mới ${totals.proteinG}/${targets.proteinG}g.`,
      actionTip: `Bù nhanh khoảng ${nutritionEvaluation.deficit.proteinG}g đạm (whey, ức gà, hoặc 2–3 quả trứng luộc).`,
    };
  } else if (nutritionEvaluation.status === 'over') {
    nutritionPillar = {
      id: 'nutrition',
      title: 'Ăn uống',
      status: 'partial',
      score: 22,
      maxScore: 35,
      summary: `Vượt nhẹ +${nutritionEvaluation.surplusCalories} kcal (${totals.calories}/${targets.calories} kcal • ${totals.proteinG}g đạm).`,
      actionTip:
        'Ngày mai giữ khẩu phần tinh bột/dầu mỡ gọn hơn một chút.',
    };
  } else if (
    nutritionEvaluation.calorieRatio >= 0.7 &&
    nutritionEvaluation.proteinRatio >= 0.7
  ) {
    nutritionPillar = {
      id: 'nutrition',
      title: 'Ăn uống',
      status: 'partial',
      score: 20,
      maxScore: 35,
      summary: `Gần chạm mục tiêu (${totals.calories}/${targets.calories} kcal • ${totals.proteinG}/${targets.proteinG}g đạm).`,
      actionTip: `Ăn thêm bữa nhẹ tối (${nutritionEvaluation.deficit.calories} kcal, ${nutritionEvaluation.deficit.proteinG}g đạm) trước khi ngủ 60–90 phút.`,
    };
  } else {
    nutritionPillar = {
      id: 'nutrition',
      title: 'Ăn uống',
      status: 'miss',
      score: 0,
      maxScore: 35,
      summary:
        totals.calories === 0
          ? 'Chưa ghi nhận bữa ăn nào hôm nay.'
          : `Còn thiếu nhiều dinh dưỡng (${totals.calories}/${targets.calories} kcal • ${totals.proteinG}/${targets.proteinG}g đạm).`,
      actionTip:
        'Ghi đủ các bữa hôm nay hoặc bù thêm thực phẩm giàu đạm + tinh bột trước khi nghỉ.',
    };
  }

  let sleepPillar: EndOfDayPillar;
  const { sleepHours } = habits;
  if (sleepHours !== null && sleepHours >= 7 && sleepHours <= 9.5) {
    sleepPillar = {
      id: 'sleep',
      title: 'Giấc ngủ',
      status: 'pass',
      score: 25,
      maxScore: 25,
      summary: `Ngủ đủ ${sleepHours} giờ — tốt cho phục hồi cơ bắp.`,
      actionTip: null,
    };
  } else if (
    sleepHours !== null &&
    ((sleepHours >= 6 && sleepHours < 7) || sleepHours > 9.5)
  ) {
    sleepPillar = {
      id: 'sleep',
      title: 'Giấc ngủ',
      status: 'partial',
      score: 14,
      maxScore: 25,
      summary: `Ngủ ${sleepHours} giờ — chưa vào vùng tối ưu 7–8 giờ.`,
      actionTip: `Tối nay hãy bắt đầu thư giãn lúc ${sleepSchedule.windDownTime} và lên giường lúc ${sleepSchedule.idealBedtime}.`,
    };
  } else if (sleepHours === null) {
    sleepPillar = {
      id: 'sleep',
      title: 'Giấc ngủ',
      status: 'miss',
      score: 0,
      maxScore: 25,
      summary: 'Chưa ghi giờ ngủ hôm nay.',
      actionTip: `Điền số giờ ngủ đêm qua và đặt lịch lên giường lúc ${sleepSchedule.idealBedtime} tối nay.`,
    };
  } else {
    sleepPillar = {
      id: 'sleep',
      title: 'Giấc ngủ',
      status: 'miss',
      score: 0,
      maxScore: 25,
      summary: `Thiếu ngủ (${sleepHours} giờ) — dễ giảm hiệu suất tập và hồi phục.`,
      actionTip: `Ưu tiên đi ngủ sớm lúc ${sleepSchedule.idealBedtime} (muộn nhất ${sleepSchedule.latestBedtime}) tối nay.`,
    };
  }

  const safeTarget = Math.max(250, waterTargetMl);
  const waterRatio = habits.waterMl / safeTarget;
  const remainingWater = Math.max(0, safeTarget - habits.waterMl);

  let hydrationPillar: EndOfDayPillar;
  if (waterRatio >= 0.9) {
    hydrationPillar = {
      id: 'hydration',
      title: 'Nước uống',
      status: 'pass',
      score: 20,
      maxScore: 20,
      summary: `Uống đủ nước (${habits.waterMl}/${safeTarget} ml).`,
      actionTip: null,
    };
  } else if (waterRatio >= 0.6) {
    hydrationPillar = {
      id: 'hydration',
      title: 'Nước uống',
      status: 'partial',
      score: 10,
      maxScore: 20,
      summary: `Uống ${habits.waterMl}/${safeTarget} ml — còn thiếu ${remainingWater} ml.`,
      actionTip: `Uống thêm khoảng ${remainingWater} ml nước rải đều trước khi đi ngủ 1 tiếng.`,
    };
  } else {
    hydrationPillar = {
      id: 'hydration',
      title: 'Nước uống',
      status: 'miss',
      score: 0,
      maxScore: 20,
      summary: `Uống còn ít (${habits.waterMl}/${safeTarget} ml).`,
      actionTip:
        'Bổ sung thêm nước ngay tối nay và chuẩn bị sẵn bình nước cho ngày mai.',
    };
  }

  let workoutPillar: EndOfDayPillar;
  if (!isWorkoutDay) {
    workoutPillar = {
      id: 'workout',
      title: 'Lịch tập / Hồi phục',
      status: 'pass',
      score: 20,
      maxScore: 20,
      summary: 'Ngày nghỉ hồi phục đúng lịch trình.',
      actionTip: null,
    };
  } else if (workoutCompleted) {
    workoutPillar = {
      id: 'workout',
      title: 'Lịch tập / Hồi phục',
      status: 'pass',
      score: 20,
      maxScore: 20,
      summary: 'Đã hoàn thành buổi tập hôm nay.',
      actionTip: null,
    };
  } else {
    workoutPillar = {
      id: 'workout',
      title: 'Lịch tập / Hồi phục',
      status: 'miss',
      score: 0,
      maxScore: 20,
      summary: 'Chưa hoàn thành buổi tập theo lịch hôm nay.',
      actionTip:
        'Nếu hôm nay bận đột xuất, bạn có thể dời buổi tập sang ngày trống ở tab Lịch tập.',
    };
  }

  const pillars = [
    nutritionPillar,
    sleepPillar,
    hydrationPillar,
    workoutPillar,
  ];
  const score = pillars.reduce((sum, pillar) => sum + pillar.score, 0);
  const passedCount = pillars.filter(
    (pillar) => pillar.status === 'pass',
  ).length;

  let grade: EndOfDayGrade;
  let headline: string;
  if (score >= 85) {
    grade = 'excellent';
    headline = 'Ngày ăn ngủ & tập luyện xuất sắc';
  } else if (score >= 65) {
    grade = 'good';
    headline = 'Khá tốt — chỉ cần điều chỉnh nhẹ';
  } else if (score >= 40) {
    grade = 'fair';
    headline = 'Đạt một phần — nên bù thêm tối nay';
  } else {
    grade = 'needs_attention';
    headline = 'Chưa đủ mục tiêu — ưu tiên ăn ngủ lại';
  }

  const highlights = pillars
    .filter((pillar) => pillar.status === 'pass')
    .map((pillar) => pillar.summary);
  const actionItems = pillars
    .filter((pillar) => pillar.status !== 'pass' && pillar.actionTip !== null)
    .map((pillar) => pillar.actionTip as string);

  return {
    score,
    passedCount,
    totalPillars: 4,
    grade,
    headline,
    pillars,
    highlights,
    actionItems,
  };
}

/** Normalizes Vietnamese text for diacritic-insensitive, case-insensitive search matching. */
export function normalizeVietnameseSearch(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ');
}

/** Returns true when every whitespace-delimited token of query appears in the food's searchable text. */
export function matchesFoodSearch(food: FoodItem, query: string): boolean {
  const normalizedQuery = normalizeVietnameseSearch(query);
  if (!normalizedQuery) return true;

  const haystack = normalizeVietnameseSearch(
    `${food.name} ${food.servingLabel} ${food.muscleNote}`,
  );
  const tokens = normalizedQuery.split(' ');
  return tokens.every((token) => haystack.includes(token));
}
