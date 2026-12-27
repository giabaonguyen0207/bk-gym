import { diffDays } from '../lib/dateUtils';
import type { WeightLog } from '../types/domain';

const SVG_WIDTH = 600;
const SVG_HEIGHT = 250;
const PAD_LEFT = 48;
const PAD_RIGHT = 20;
const PAD_TOP = 20;
const PAD_BOTTOM = 34;
const PLOT_WIDTH = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;
const GOAL_TOTAL_DAYS = 364; // 52 weeks

const WEEK_TICKS = [
  { day: 0, label: 'Tuần 1' },
  { day: 84, label: 'Tuần 13' },
  { day: 175, label: 'Tuần 26' },
  { day: 266, label: 'Tuần 39' },
  { day: 364, label: 'Tuần 52' },
] as const;

function safeDayOffset(startDate: string, logDate: string): number {
  try {
    return diffDays(startDate, logDate);
  } catch {
    return 0;
  }
}

/** Pure responsive SVG chart comparing logged morning weights against the 52-week linear target line. */
export function WeightChart({
  weightLogs,
  startDate,
  startWeightKg,
  targetWeightKg,
}: {
  weightLogs: WeightLog[];
  startDate: string;
  startWeightKg: number;
  targetWeightKg: number;
}) {
  const sortedLogs = [...weightLogs].sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  const offsets = sortedLogs.map((log) =>
    Math.max(0, safeDayOffset(startDate, log.date)),
  );
  const maxDay = Math.max(GOAL_TOTAL_DAYS, ...offsets);

  const weights = [
    startWeightKg,
    targetWeightKg,
    ...sortedLogs.map((log) => log.weightKg),
  ].filter((w) => Number.isFinite(w));
  const rawMin = weights.length > 0 ? Math.min(...weights) : 50;
  const rawMax = weights.length > 0 ? Math.max(...weights) : 65;

  let minY = Math.floor(rawMin - 1.5);
  let maxY = Math.ceil(rawMax + 1.5);
  if (maxY - minY < 4) {
    minY = Math.floor(rawMin - 2);
    maxY = minY + 4;
  }
  const ySpan = Math.max(1, maxY - minY);

  const xForDay = (day: number): number =>
    PAD_LEFT + (Math.max(0, Math.min(maxDay, day)) / maxDay) * PLOT_WIDTH;

  const yForWeight = (kg: number): number =>
    PAD_TOP + ((maxY - kg) / ySpan) * PLOT_HEIGHT;

  const yTickCount = 4;
  const yTicks = Array.from({ length: yTickCount + 1 }, (_, i) => {
    const ratio = i / yTickCount;
    const value = minY + ratio * ySpan;
    return {
      value: Math.round(value * 10) / 10,
      y: yForWeight(value),
    };
  });

  const goalStart = {
    x: xForDay(0),
    y: yForWeight(startWeightKg),
  };
  const goalEnd = {
    x: xForDay(GOAL_TOTAL_DAYS),
    y: yForWeight(targetWeightKg),
  };

  const plottedPoints = sortedLogs.map((log, idx) => ({
    ...log,
    x: xForDay(offsets[idx]),
    y: yForWeight(log.weightKg),
  }));

  const polylinePoints = plottedPoints
    .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(' ');

  const baselineY = PAD_TOP + PLOT_HEIGHT;
  const areaPath =
    plottedPoints.length >= 2
      ? [
          `M ${plottedPoints[0].x.toFixed(1)} ${baselineY.toFixed(1)}`,
          ...plottedPoints.map(
            (pt) => `L ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
          ),
          `L ${plottedPoints[plottedPoints.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)}`,
          'Z',
        ].join(' ')
      : '';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs">
        <span className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
          <span
            className="inline-block h-1 w-5 rounded-full bg-emerald-500"
            aria-hidden={true}
          />
          Cân nặng thực tế
        </span>
        <span className="inline-flex items-center gap-2 font-medium text-slate-500 dark:text-slate-400">
          <span
            className="inline-block h-0.5 w-5 border-t-2 border-dashed border-orange-400"
            aria-hidden={true}
          />
          Mục tiêu 52 tuần ({startWeightKg} → {targetWeightKg} kg)
        </span>
      </div>

      <div className="card-muted p-2.5 sm:p-4">
        <svg
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label="Biểu đồ cân nặng theo mục tiêu 52 tuần"
        >
          <defs>
            <linearGradient id="weightAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22c55e" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#22c55e" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal gridlines & Y-axis labels */}
          {yTicks.map((tick) => (
            <g key={tick.value}>
              <line
                x1={PAD_LEFT}
                y1={tick.y}
                x2={SVG_WIDTH - PAD_RIGHT}
                y2={tick.y}
                stroke="currentColor"
                strokeDasharray="3 4"
                className="text-slate-200 dark:text-slate-800"
                strokeWidth={1}
              />
              <text
                x={PAD_LEFT - 8}
                y={tick.y + 4}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 text-[11px] font-medium tabular-nums"
              >
                {tick.value}
              </text>
            </g>
          ))}

          {/* X-axis baseline & week ticks */}
          <line
            x1={PAD_LEFT}
            y1={baselineY}
            x2={SVG_WIDTH - PAD_RIGHT}
            y2={baselineY}
            stroke="currentColor"
            className="text-slate-300 dark:text-slate-700"
            strokeWidth={1.25}
          />
          {WEEK_TICKS.map((tick) => {
            const x = xForDay(tick.day);
            return (
              <text
                key={tick.label}
                x={x}
                y={SVG_HEIGHT - 8}
                textAnchor={
                  tick.day === 0
                    ? 'start'
                    : tick.day === GOAL_TOTAL_DAYS
                      ? 'end'
                      : 'middle'
                }
                className="fill-slate-500 dark:fill-slate-400 text-[11px] font-medium"
              >
                {tick.label}
              </text>
            );
          })}

          {/* 52-week linear goal line */}
          <line
            data-testid="weight-goal-line"
            x1={goalStart.x}
            y1={goalStart.y}
            x2={goalEnd.x}
            y2={goalEnd.y}
            stroke="#fb923c"
            strokeOpacity={0.75}
            strokeWidth={2}
            strokeDasharray="6 4"
          />

          {/* Area fill under actual weight trend */}
          {areaPath && <path d={areaPath} fill="url(#weightAreaGrad)" />}

          {/* Actual weight trend line */}
          {plottedPoints.length >= 2 && (
            <polyline
              data-testid="weight-actual-line"
              fill="none"
              stroke="#22c55e"
              strokeWidth={3}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polylinePoints}
            />
          )}

          {/* Logged weigh-in points with subtle halo */}
          {plottedPoints.map((pt) => (
            <g key={pt.date}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={8}
                fill="#22c55e"
                fillOpacity={0.18}
              />
              <circle
                data-testid="weight-chart-dot"
                cx={pt.x}
                cy={pt.y}
                r={4.5}
                fill="#22c55e"
                className="stroke-white dark:stroke-slate-950"
                strokeWidth={2}
              >
                <title>{`${pt.date}: ${pt.weightKg} kg`}</title>
              </circle>
            </g>
          ))}
        </svg>

        {sortedLogs.length === 0 && (
          <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">
            Chưa có dữ liệu cân nặng. Hãy ghi cân buổi sáng đầu tiên để theo dõi đường tiến độ.
          </p>
        )}
      </div>

      <p className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        Lưu ý thực tế: Cân nặng dao động ±0.3–0.8 kg theo ngày do lượng nước, muối và bữa ăn tối hôm trước là bình thường. Khi theo{' '}
        <strong className="text-slate-800 dark:text-slate-200">Lean Bulk</strong> hoặc{' '}
        <strong className="text-slate-800 dark:text-slate-200">Mini-Cut</strong>, hãy nhìn xu hướng trung bình 2–4 tuần thay vì một ngày đơn lẻ.
      </p>
    </div>
  );
}
