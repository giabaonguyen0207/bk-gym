import {
  EXERCISES_BY_ID,
  PHASE_DEFINITIONS,
  WORKOUT_TEMPLATES_BY_ID,
} from '../data/exercises';
import type {
  PhaseNumber,
  ScheduleState,
  Weekday,
  WeeklySlot,
  WorkoutTemplate,
} from '../types/domain';
import { addDays, diffWeeks, getIsoWeekMonday } from './dateUtils';

export const GOOGLE_CALENDAR_IMPORT_URL =
  'https://calendar.google.com/calendar/u/0/r/settings/export';

const GOOGLE_CALENDAR_RENDER_URL =
  'https://calendar.google.com/calendar/render';
const TIMEZONE_ID = 'Asia/Ho_Chi_Minh';
const MAX_ICS_LINE_OCTETS = 75;
const MAX_DAY_MINUTES = 23 * 60 + 59;
const DEFAULT_DURATION_MINUTES = 60;

const ICS_WEEKDAYS: Record<Weekday, string> = {
  0: 'SU',
  1: 'MO',
  2: 'TU',
  3: 'WE',
  4: 'TH',
  5: 'FR',
  6: 'SA',
};

const utf8Encoder = new TextEncoder();

/** Returns true when value is a strict 24-hour HH:MM string (00:00..23:59). */
export function isValidTimeHhMm(value: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

function parseTimeMinutes(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    return 17 * 60;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return 17 * 60;
  }
  return hours * 60 + minutes;
}

function formatTimeMinutes(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(MAX_DAY_MINUTES, totalMinutes));
  const hours = String(Math.floor(clamped / 60)).padStart(2, '0');
  const minutes = String(clamped % 60).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/** Clamps invalid endTime <= startTime to startTime + 60 minutes (capped at 23:59). */
export function normalizeTimeRange(
  startTime: string,
  endTime: string,
): { startTime: string; endTime: string } {
  const startMinutes = parseTimeMinutes(startTime);
  const rawEndMinutes = parseTimeMinutes(endTime);
  const endMinutes =
    rawEndMinutes <= startMinutes
      ? Math.min(MAX_DAY_MINUTES, startMinutes + DEFAULT_DURATION_MINUTES)
      : rawEndMinutes;

  return {
    startTime: formatTimeMinutes(startMinutes),
    endTime: formatTimeMinutes(endMinutes),
  };
}

/** Escapes special RFC 5545 TEXT characters (\, newline, ;, ,). */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** Folds an ICS content line to <= 75 UTF-8 octets per line without splitting code points. */
export function foldIcsLine(line: string): string {
  if (utf8Encoder.encode(line).length <= MAX_ICS_LINE_OCTETS) {
    return line;
  }

  const lines: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const char of line) {
    const charBytes = utf8Encoder.encode(char).length;
    if (currentBytes + charBytes > MAX_ICS_LINE_OCTETS && current.length > 0) {
      lines.push(current);
      current = ` ${char}`;
      currentBytes = 1 + charBytes;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }

  if (current.length > 0) {
    lines.push(current);
  }

  return lines.join('\r\n');
}

/** Formats a workout template and phase guidance into a readable Vietnamese summary. */
export function formatExerciseSummary(
  template: WorkoutTemplate,
  phase: PhaseNumber,
): string {
  const phaseDef = PHASE_DEFINITIONS[phase];
  const header = [
    `${template.title} (~${template.estimatedMinutes} phút)`,
    `Mục tiêu: ${template.focus}`,
    `Giai đoạn ${phaseDef.number}: ${phaseDef.title}`,
    `Nhịp tập: ${phaseDef.repRestNote}`,
    '',
    'Bài tập:',
  ];

  const exerciseLines = template.exercises.map((target, index) => {
    const exercise = EXERCISES_BY_ID[target.exerciseId];
    const name = exercise ? exercise.nameVi : target.exerciseId;
    return `${index + 1}. ${name} — ${target.sets} set × ${target.reps} (nghỉ ${target.restSeconds}s)`;
  });

  return [...header, ...exerciseLines].join('\n');
}

function dateForWeekdayInIsoWeek(dateStr: string, weekday: Weekday): string {
  const monday = getIsoWeekMonday(dateStr);
  const offsetFromMonday = weekday === 0 ? 6 : weekday - 1;
  return addDays(monday, offsetFromMonday);
}

function toIcsDateTime(dateStr: string, timeStr: string): string {
  const compactDate = dateStr.replace(/-/g, '');
  const compactTime = `${timeStr.replace(':', '')}00`;
  return `${compactDate}T${compactTime}`;
}

function swapAbTemplateId(templateId: string): string {
  if (templateId === 'fb_a') {
    return 'fb_b';
  }
  if (templateId === 'fb_b') {
    return 'fb_a';
  }
  return templateId;
}

type VeventInput = {
  uid: string;
  dtStamp: string;
  eventDateStr: string;
  startTime: string;
  endTime: string;
  interval: 1 | 2;
  byDay: string;
  title: string;
  description: string;
};

function buildVeventLines(input: VeventInput): string[] {
  const normalized = normalizeTimeRange(input.startTime, input.endTime);
  const dtStart = toIcsDateTime(input.eventDateStr, normalized.startTime);
  const dtEnd = toIcsDateTime(input.eventDateStr, normalized.endTime);

  return [
    'BEGIN:VEVENT',
    `UID:${input.uid}`,
    `DTSTAMP:${input.dtStamp}`,
    `DTSTART;TZID=${TIMEZONE_ID}:${dtStart}`,
    `DTEND;TZID=${TIMEZONE_ID}:${dtEnd}`,
    `RRULE:FREQ=WEEKLY;INTERVAL=${input.interval};BYDAY=${input.byDay}`,
    `SUMMARY:${escapeIcsText(input.title)}`,
    `DESCRIPTION:${escapeIcsText(input.description)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Nhắc trước 30 phút: ${input.title}`)}`,
    'TRIGGER:-PT30M',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Nhắc trước 10 phút: ${input.title}`)}`,
    'TRIGGER:-PT10M',
    'END:VALARM',
    'END:VEVENT',
  ];
}

function resolveTemplateContent(
  templateId: string,
  phase: PhaseNumber,
): { title: string; description: string } {
  const template = WORKOUT_TEMPLATES_BY_ID[templateId];
  if (!template) {
    return {
      title: `BK Gym • ${templateId}`,
      description: templateId,
    };
  }
  return {
    title: `BK Gym • ${template.title}`,
    description: formatExerciseSummary(template, phase),
  };
}

function buildSlotVevent(
  slot: WeeklySlot,
  weekMonday: string,
  templateId: string,
  phase: PhaseNumber,
  interval: 1 | 2,
  weekTag: string,
  dtStamp: string,
): string[] {
  const eventDateStr = dateForWeekdayInIsoWeek(weekMonday, slot.weekday);
  const { title, description } = resolveTemplateContent(templateId, phase);

  return buildVeventLines({
    uid: `bk-gym-${slot.id}-${weekTag}-${eventDateStr}@bkgymcoach.local`,
    dtStamp,
    eventDateStr,
    startTime: slot.startTime,
    endTime: slot.endTime,
    interval,
    byDay: ICS_WEEKDAYS[slot.weekday],
    title,
    description,
  });
}

/** Generates an RFC 5545 .ics calendar string for the user's weekly workout schedule. */
export function generateWeeklyIcs(
  schedule: ScheduleState,
  todayStr: string,
): string {
  const dtStamp = `${todayStr.replace(/-/g, '')}T000000Z`;
  const todayMonday = getIsoWeekMonday(todayStr);
  const isAlternatingAb =
    schedule.sessionsPerWeek === 3 && !schedule.examWeekMode;

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BK Gym Coach//Schedule Exporter//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:BK Gym Coach',
    `X-WR-TIMEZONE:${TIMEZONE_ID}`,
    'BEGIN:VTIMEZONE',
    `TZID:${TIMEZONE_ID}`,
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0700',
    'TZOFFSETTO:+0700',
    'TZNAME:+07',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  if (isAlternatingAb) {
    const anchorMonday = getIsoWeekMonday(schedule.abAnchorWeekMonday);
    const isTodayOddWeek =
      Math.abs(diffWeeks(anchorMonday, todayMonday)) % 2 === 1;
    const weekAMonday = isTodayOddWeek
      ? addDays(todayMonday, -7)
      : todayMonday;
    const weekBMonday = addDays(weekAMonday, 7);

    for (const slot of schedule.weeklySlots) {
      lines.push(
        ...buildSlotVevent(
          slot,
          weekAMonday,
          slot.templateId,
          schedule.currentPhase,
          2,
          'week-a',
          dtStamp,
        ),
      );
      lines.push(
        ...buildSlotVevent(
          slot,
          weekBMonday,
          swapAbTemplateId(slot.templateId),
          schedule.currentPhase,
          2,
          'week-b',
          dtStamp,
        ),
      );
    }
  } else {
    for (const slot of schedule.weeklySlots) {
      lines.push(
        ...buildSlotVevent(
          slot,
          todayMonday,
          slot.templateId,
          schedule.currentPhase,
          1,
          'weekly',
          dtStamp,
        ),
      );
    }
  }

  lines.push('END:VCALENDAR');

  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

/** Builds a Google Calendar recurring event template deep link. */
export function buildGoogleCalendarEventUrl(params: {
  title: string;
  weekday: Weekday;
  startTime: string;
  endTime: string;
  details: string;
  interval?: 1 | 2;
  anchorDateStr: string;
}): string {
  const normalized = normalizeTimeRange(params.startTime, params.endTime);
  const eventDateStr = dateForWeekdayInIsoWeek(
    params.anchorDateStr,
    params.weekday,
  );
  const startDateTime = toIcsDateTime(eventDateStr, normalized.startTime);
  const endDateTime = toIcsDateTime(eventDateStr, normalized.endTime);
  const interval = params.interval ?? 1;
  const byDay = ICS_WEEKDAYS[params.weekday];

  const url = new URL(GOOGLE_CALENDAR_RENDER_URL);
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', params.title);
  url.searchParams.set('dates', `${startDateTime}/${endDateTime}`);
  url.searchParams.set('details', params.details);
  url.searchParams.set('ctz', TIMEZONE_ID);
  url.searchParams.set(
    'recur',
    `RRULE:FREQ=WEEKLY;INTERVAL=${interval};BYDAY=${byDay}`,
  );

  return url.toString();
}
