import { describe, expect, it } from 'vitest';
import { WORKOUT_TEMPLATES_BY_ID } from '../../data/exercises';
import type { ScheduleState } from '../../types/domain';
import { buildWeeklySlots } from '../scheduleEngine';
import {
  GOOGLE_CALENDAR_IMPORT_URL,
  buildGoogleCalendarEventUrl,
  escapeIcsText,
  foldIcsLine,
  formatExerciseSummary,
  generateWeeklyIcs,
  normalizeTimeRange,
} from '../calendarExporter';

function makeSchedule(overrides: Partial<ScheduleState> = {}): ScheduleState {
  const sessionsPerWeek = overrides.sessionsPerWeek ?? 3;
  const defaultStartTime = overrides.defaultStartTime ?? '17:00';
  const defaultEndTime = overrides.defaultEndTime ?? '18:00';
  const abAnchorWeekMonday = overrides.abAnchorWeekMonday ?? '2026-12-21';

  return {
    currentPhase: 1,
    dismissedPhasePromptForPhase: null,
    examWeekMode: false,
    sessionsPerWeek,
    defaultStartTime,
    defaultEndTime,
    weeklySlots: buildWeeklySlots(
      sessionsPerWeek,
      defaultStartTime,
      defaultEndTime,
    ),
    savedSlotsBeforeExam: null,
    abAnchorWeekMonday,
    lastDeloadWeekMonday: null,
    weeklyTargetsByWeek: {
      [abAnchorWeekMonday]: sessionsPerWeek,
    },
    ...overrides,
  };
}

describe('calendarExporter', () => {
  it('exposes the official Google Calendar import URL', () => {
    expect(GOOGLE_CALENDAR_IMPORT_URL).toBe(
      'https://calendar.google.com/calendar/u/0/r/settings/export',
    );
  });

  it('escapes RFC 5545 text characters correctly', () => {
    expect(escapeIcsText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
    expect(escapeIcsText('line1\r\nline2\rline3')).toBe(
      'line1\\nline2\\nline3',
    );
  });

  it('folds UTF-8 lines longer than 75 octets without splitting Vietnamese characters', () => {
    const shortLine = 'SUMMARY:Full Body A';
    expect(foldIcsLine(shortLine)).toBe(shortLine);

    const longVietnameseLine =
      'DESCRIPTION:Giai đoạn 1: Tái khởi động & Trí nhớ cơ bắp — Đẩy ngực ngang tạ đòn, Kéo xô cáp rộng tay, Squat tạ đòn';
    const folded = foldIcsLine(longVietnameseLine);
    expect(folded).toContain('\r\n ');

    const encoder = new TextEncoder();
    const physicalLines = folded.split('\r\n');
    expect(physicalLines.length).toBeGreaterThan(1);

    for (const [index, physicalLine] of physicalLines.entries()) {
      expect(encoder.encode(physicalLine).length).toBeLessThanOrEqual(75);
      if (index > 0) {
        expect(physicalLine.startsWith(' ')).toBe(true);
      }
      expect(physicalLine).not.toContain('\uFFFD');
    }

    const unfolded = folded.replace(/\r\n /g, '');
    expect(unfolded).toBe(longVietnameseLine);
  });

  it('normalizes invalid time ranges by clamping endTime <= startTime to +60m capped at 23:59', () => {
    expect(normalizeTimeRange('17:00', '18:30')).toEqual({
      startTime: '17:00',
      endTime: '18:30',
    });
    expect(normalizeTimeRange('18:00', '17:00')).toEqual({
      startTime: '18:00',
      endTime: '19:00',
    });
    expect(normalizeTimeRange('18:00', '18:00')).toEqual({
      startTime: '18:00',
      endTime: '19:00',
    });
    expect(normalizeTimeRange('23:15', '22:00')).toEqual({
      startTime: '23:15',
      endTime: '23:59',
    });
  });

  it('formats workout exercise summary with phase guidance and Vietnamese exercise names', () => {
    const summary = formatExerciseSummary(WORKOUT_TEMPLATES_BY_ID.fb_a, 1);
    expect(summary).toContain('Full Body A');
    expect(summary).toContain('Giai đoạn 1');
    expect(summary).toContain('Squat tạ đòn');
    expect(summary).toContain('Đẩy ngực ngang tạ đòn');
    expect(summary).toContain('3 set × 8–12');
  });

  describe('generateWeeklyIcs', () => {
    it('uses CRLF line endings, VTIMEZONE Asia/Ho_Chi_Minh (+0700), and 30m/10m VALARMs on every VEVENT', () => {
      const schedule = makeSchedule({ sessionsPerWeek: 4 });
      const ics = generateWeeklyIcs(schedule, '2026-12-23');

      expect(ics.endsWith('\r\n')).toBe(true);
      expect(ics.replace(/\r\n/g, '')).not.toContain('\n');

      expect(ics).toContain('BEGIN:VCALENDAR\r\n');
      expect(ics).toContain('END:VCALENDAR\r\n');
      expect(ics).toContain('BEGIN:VTIMEZONE\r\n');
      expect(ics).toContain('TZID:Asia/Ho_Chi_Minh\r\n');
      expect(ics).toContain('TZOFFSETTO:+0700\r\n');

      const encoder = new TextEncoder();
      for (const line of ics.split('\r\n')) {
        expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
      }

      const events = ics.split('BEGIN:VEVENT\r\n').slice(1);
      expect(events).toHaveLength(4);
      for (const event of events) {
        expect(event).toContain('TRIGGER:-PT30M\r\n');
        expect(event).toContain('TRIGGER:-PT10M\r\n');
      }
    });

    it('emits 6 INTERVAL=2 VEVENTs for 3-day alternating Full Body A/B anchored to abAnchorWeekMonday', () => {
      const schedule = makeSchedule({
        sessionsPerWeek: 3,
        abAnchorWeekMonday: '2026-12-21',
      });

      const icsEvenWeek = generateWeeklyIcs(schedule, '2026-12-23');
      const unfoldedEven = icsEvenWeek.replace(/\r\n /g, '');
      const eventsEven = unfoldedEven.split('BEGIN:VEVENT\r\n').slice(1);

      expect(eventsEven).toHaveLength(6);
      for (const event of eventsEven) {
        expect(event).toMatch(
          /RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=(MO|WE|FR)\r\n/,
        );
      }

      // Week A (2026-12-21): Mon=Full Body A, Wed=Full Body B, Fri=Full Body A
      // Week B (2026-12-28): Mon=Full Body B, Wed=Full Body A, Fri=Full Body B
      const summariesWithStarts = eventsEven.map((event) => ({
        dtstart: /DTSTART;TZID=Asia\/Ho_Chi_Minh:(\d{8}T\d{6})/.exec(
          event,
        )?.[1],
        summary: /SUMMARY:([^\r\n]+)/.exec(event)?.[1],
        rrule: /RRULE:([^\r\n]+)/.exec(event)?.[1],
      }));

      expect(summariesWithStarts).toContainEqual({
        dtstart: '20261221T170000',
        summary: expect.stringContaining('Full Body A'),
        rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO',
      });
      expect(summariesWithStarts).toContainEqual({
        dtstart: '20261223T170000',
        summary: expect.stringContaining('Full Body B'),
        rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=WE',
      });
      expect(summariesWithStarts).toContainEqual({
        dtstart: '20261225T170000',
        summary: expect.stringContaining('Full Body A'),
        rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=FR',
      });
      expect(summariesWithStarts).toContainEqual({
        dtstart: '20261228T170000',
        summary: expect.stringContaining('Full Body B'),
        rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO',
      });
      expect(summariesWithStarts).toContainEqual({
        dtstart: '20261230T170000',
        summary: expect.stringContaining('Full Body A'),
        rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=WE',
      });
      expect(summariesWithStarts).toContainEqual({
        dtstart: '20270101T170000',
        summary: expect.stringContaining('Full Body B'),
        rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=FR',
      });

      // When exported from an odd week (2026-12-30), parity still aligns with abAnchorWeekMonday
      const icsOddWeek = generateWeeklyIcs(schedule, '2026-12-30');
      const unfoldedOdd = icsOddWeek.replace(/\r\n /g, '');
      const eventsOdd = unfoldedOdd.split('BEGIN:VEVENT\r\n').slice(1);
      expect(eventsOdd).toHaveLength(6);
      expect(unfoldedOdd).toContain('DTSTART;TZID=Asia/Ho_Chi_Minh:20261221T170000');
      expect(unfoldedOdd).toContain('DTSTART;TZID=Asia/Ho_Chi_Minh:20261228T170000');
    });

    it('emits 4 INTERVAL=1 VEVENTs for 4-day Upper / Lower', () => {
      const schedule = makeSchedule({ sessionsPerWeek: 4 });
      const ics = generateWeeklyIcs(schedule, '2026-12-23').replace(
        /\r\n /g,
        '',
      );
      const events = ics.split('BEGIN:VEVENT\r\n').slice(1);

      expect(events).toHaveLength(4);
      const rrules = events.map((e) => /RRULE:([^\r\n]+)/.exec(e)?.[1]);
      expect(rrules).toEqual([
        'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO',
        'FREQ=WEEKLY;INTERVAL=1;BYDAY=TU',
        'FREQ=WEEKLY;INTERVAL=1;BYDAY=TH',
        'FREQ=WEEKLY;INTERVAL=1;BYDAY=FR',
      ]);
    });

    it('emits 2 INTERVAL=1 VEVENTs when examWeekMode is enabled', () => {
      const schedule = makeSchedule({
        sessionsPerWeek: 3,
        examWeekMode: true,
        weeklySlots: buildWeeklySlots(2, '17:00', '18:00'),
      });
      const ics = generateWeeklyIcs(schedule, '2026-12-23').replace(
        /\r\n /g,
        '',
      );
      const events = ics.split('BEGIN:VEVENT\r\n').slice(1);

      expect(events).toHaveLength(2);
      expect(events[0]).toContain('RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=MO');
      expect(events[1]).toContain('RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=TH');
    });

    it('guards endTime <= startTime without producing negative duration', () => {
      const slots = buildWeeklySlots(2, '18:00', '17:00');
      const schedule = makeSchedule({
        sessionsPerWeek: 2,
        defaultStartTime: '18:00',
        defaultEndTime: '17:00',
        weeklySlots: slots,
      });

      const ics = generateWeeklyIcs(schedule, '2026-12-21').replace(
        /\r\n /g,
        '',
      );
      expect(ics).toContain('DTSTART;TZID=Asia/Ho_Chi_Minh:20261221T180000');
      expect(ics).toContain('DTEND;TZID=Asia/Ho_Chi_Minh:20261221T190000');
    });
  });

  describe('buildGoogleCalendarEventUrl', () => {
    it('builds a valid Google Calendar template deep link with recurrence and timezone', () => {
      const urlString = buildGoogleCalendarEventUrl({
        title: 'BK Gym • Upper A',
        weekday: 1,
        startTime: '17:30',
        endTime: '18:45',
        details: '1. Đẩy ngực ngang tạ đòn — 4 set × 6–10',
        anchorDateStr: '2026-12-23',
      });

      const parsed = new URL(urlString);
      expect(`${parsed.origin}${parsed.pathname}`).toBe(
        'https://calendar.google.com/calendar/render',
      );
      expect(parsed.searchParams.get('action')).toBe('TEMPLATE');
      expect(parsed.searchParams.get('ctz')).toBe('Asia/Ho_Chi_Minh');
      expect(parsed.searchParams.get('dates')).toBe(
        '20261221T173000/20261221T184500',
      );
      expect(parsed.searchParams.get('dates')).toMatch(
        /^\d{8}T\d{6}\/\d{8}T\d{6}$/,
      );
      expect(parsed.searchParams.get('recur')).toBe(
        'RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=MO',
      );
      expect(parsed.searchParams.get('text')).toBe('BK Gym • Upper A');
      expect(parsed.searchParams.get('details')).toBe(
        '1. Đẩy ngực ngang tạ đòn — 4 set × 6–10',
      );
    });

    it('supports INTERVAL=2 and clamps endTime <= startTime in deep links', () => {
      const urlString = buildGoogleCalendarEventUrl({
        title: 'BK Gym • Full Body B',
        weekday: 3,
        startTime: '18:00',
        endTime: '17:00',
        details: 'Chi tiết buổi tập',
        interval: 2,
        anchorDateStr: '2026-12-21',
      });

      const parsed = new URL(urlString);
      expect(parsed.searchParams.get('dates')).toBe(
        '20261223T180000/20261223T190000',
      );
      expect(parsed.searchParams.get('recur')).toBe(
        'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=WE',
      );
    });
  });
});
