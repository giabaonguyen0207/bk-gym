import { useCallback, useEffect, useRef, useState } from 'react';
import { WORKOUT_TEMPLATES_BY_ID } from '../data/exercises';
import { parseLocalDate } from '../lib/dateUtils';
import { resolveWorkoutForDate } from '../lib/scheduleEngine';
import type { ScheduleState } from '../types/domain';

const REMINDER_LEAD_MINUTES = [30, 10] as const;
const MAX_TIMER_DELAY_MS = 86_400_000;

function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

function parseSlotTime(timeStr: string): { hours: number; minutes: number } | null {
  const [hStr, mStr] = timeStr.split(':');
  const hours = Number(hStr);
  const minutes = Number(mStr);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return { hours, minutes };
}

/**
 * Tracks browser Notification permission and schedules deduplicated reminders
 * 30 and 10 minutes before today's scheduled workout while the app is open.
 */
export function useBrowserReminders(
  schedule: ScheduleState,
  enabled: boolean,
  todayStr: string,
): {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  requestPermission: () => Promise<NotificationPermission | 'unsupported'>;
} {
  const supported = isNotificationSupported();
  const [permission, setPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => (supported ? window.Notification.permission : 'unsupported'));

  const firedKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!supported) {
      setPermission('unsupported');
      return;
    }
    setPermission(window.Notification.permission);
  }, [supported]);

  const requestPermission = useCallback(async (): Promise<
    NotificationPermission | 'unsupported'
  > => {
    if (!isNotificationSupported()) {
      setPermission('unsupported');
      return 'unsupported';
    }
    const nextPermission = await window.Notification.requestPermission();
    setPermission(nextPermission);
    return nextPermission;
  }, []);

  useEffect(() => {
    if (!enabled || !supported || permission !== 'granted') {
      return;
    }

    const resolved = resolveWorkoutForDate(schedule, todayStr);
    if (!resolved) {
      return;
    }

    const parsedTime = parseSlotTime(resolved.slot.startTime);
    if (!parsedTime) {
      return;
    }

    const startDate = parseLocalDate(todayStr);
    startDate.setHours(parsedTime.hours, parsedTime.minutes, 0, 0);
    const startMs = startDate.getTime();
    const nowMs = Date.now();

    const templateTitle =
      WORKOUT_TEMPLATES_BY_ID[resolved.templateId]?.title ?? 'Buổi tập hôm nay';

    const timeoutIds: number[] = [];

    for (const leadMinutes of REMINDER_LEAD_MINUTES) {
      const dedupKey = `${todayStr}:${resolved.slot.id}:${resolved.slot.startTime}:${resolved.templateId}:${leadMinutes}`;
      if (firedKeysRef.current.has(dedupKey)) {
        continue;
      }

      const triggerMs = startMs - leadMinutes * 60_000;
      const delayMs = triggerMs - nowMs;

      if (delayMs < 0 || delayMs > MAX_TIMER_DELAY_MS) {
        continue;
      }

      const timeoutId = window.setTimeout(() => {
        if (Date.now() >= startMs) {
          return;
        }
        if (firedKeysRef.current.has(dedupKey)) {
          return;
        }
        firedKeysRef.current.add(dedupKey);
        try {
          new window.Notification('Sắp đến giờ tập gym', {
            body: `${templateTitle} sẽ bắt đầu sau ${leadMinutes} phút (${resolved.slot.startTime}).`,
            tag: dedupKey,
          });
        } catch {
          // Ignore Notification constructor failures in restricted contexts
        }
      }, delayMs);

      timeoutIds.push(timeoutId);
    }

    return () => {
      for (const timeoutId of timeoutIds) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [enabled, permission, schedule, supported, todayStr]);

  return {
    supported,
    permission,
    requestPermission,
  };
}
