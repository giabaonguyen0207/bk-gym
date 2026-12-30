import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppStateProvider } from '../../context/AppStateContext';
import { WARMUP_CHECKLIST } from '../../data/exercises';
import * as audioChime from '../../lib/audioChime';
import { GOOGLE_CALENDAR_IMPORT_URL } from '../../lib/calendarExporter';
import { createInitialState } from '../../lib/storage';
import { STORAGE_KEY, type WorkoutRecord } from '../../types/domain';
import { ScheduleTab } from '../ScheduleTab';
import { WorkoutRunner } from '../WorkoutRunner';

function renderScheduleTab(
  props: Partial<{
    activeWorkoutId: string | null;
    onStartWorkout: (templateId: string) => void;
    onExitWorkout: () => void;
  }> = {},
) {
  const onStartWorkout = props.onStartWorkout ?? vi.fn();
  const onExitWorkout = props.onExitWorkout ?? vi.fn();
  return {
    onStartWorkout,
    onExitWorkout,
    ...render(
      <AppStateProvider>
        <ScheduleTab
          activeWorkoutId={props.activeWorkoutId ?? null}
          onStartWorkout={onStartWorkout}
          onExitWorkout={onExitWorkout}
        />
      </AppStateProvider>,
    ),
  };
}

function renderWorkoutRunner(
  props: Partial<{
    templateId: string;
    onFinish: (record: WorkoutRecord) => void;
    onCancel: () => void;
  }> = {},
) {
  const onFinish = props.onFinish ?? vi.fn();
  const onCancel = props.onCancel ?? vi.fn();
  return {
    onFinish,
    onCancel,
    ...render(
      <AppStateProvider>
        <WorkoutRunner
          templateId={props.templateId ?? 'fb_a'}
          onFinish={onFinish}
          onCancel={onCancel}
        />
      </AppStateProvider>,
    ),
  };
}

describe('ScheduleTab', () => {
  const originalNotification = window.Notification;

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    // Monday 2026-12-21 09:00 local time
    vi.setSystemTime(new Date(2026, 11, 21, 9, 0, 0));
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    if (originalNotification) {
      window.Notification = originalNotification;
    } else {
      // @ts-expect-error restore missing Notification in jsdom
      delete window.Notification;
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('updates displayed workout slots to 4 Upper/Lower days when changing sessions from 3 to 4', async () => {
    const user = userEvent.setup();
    renderScheduleTab();

    expect(screen.getAllByTestId('schedule-slot-card')).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: '4 buổi' }));

    const cards = screen.getAllByTestId('schedule-slot-card');
    expect(cards).toHaveLength(4);
    expect(screen.getByText(/Upper A/i)).toBeInTheDocument();
    expect(screen.getByText(/Lower A/i)).toBeInTheDocument();
    expect(screen.getByText(/Upper B/i)).toBeInTheDocument();
    expect(screen.getByText(/Lower B/i)).toBeInTheDocument();
  });

  it('toggles "Chế độ Tuần thi (2 buổi)" to 2 compact Full Body slots and restores previous schedule when turned off', async () => {
    const user = userEvent.setup();
    renderScheduleTab();

    await user.click(screen.getByRole('button', { name: '4 buổi' }));
    expect(screen.getAllByTestId('schedule-slot-card')).toHaveLength(4);

    const examSwitch = screen.getByRole('switch', {
      name: /Chế độ Tuần thi \(2 buổi\)/i,
    });
    await user.click(examSwitch);

    expect(screen.getAllByTestId('schedule-slot-card')).toHaveLength(2);
    expect(screen.getByText(/Full Body Rút Gọn A/i)).toBeInTheDocument();
    expect(screen.getByText(/Full Body Rút Gọn B/i)).toBeInTheDocument();

    await user.click(examSwitch);

    expect(screen.getAllByTestId('schedule-slot-card')).toHaveLength(4);
    expect(screen.getByText(/Upper A/i)).toBeInTheDocument();
    expect(screen.getByText(/Lower B/i)).toBeInTheDocument();
  });

  it('shows a duplicate weekday warning badge when two slots pick the same weekday', async () => {
    const user = userEvent.setup();
    renderScheduleTab();

    expect(screen.queryByText(/Trùng thứ/i)).not.toBeInTheDocument();

    const cards = screen.getAllByTestId('schedule-slot-card');
    const secondSlotWeekdaySelect = within(cards[1]).getByRole('combobox', {
      name: /Ngày tập/i,
    });
    await user.selectOptions(secondSlotWeekdaySelect, '1');

    expect(screen.getAllByText(/Trùng thứ/i).length).toBeGreaterThanOrEqual(1);
  });

  it('applies default time range to all slots when clicking "Áp dụng khung giờ cho tất cả các buổi"', async () => {
    const user = userEvent.setup();
    renderScheduleTab();

    const defaultStart = screen.getByLabelText(/Giờ bắt đầu mặc định/i);
    const defaultEnd = screen.getByLabelText(/Giờ kết thúc mặc định/i);

    fireEvent.change(defaultStart, { target: { value: '18:30' } });
    fireEvent.change(defaultEnd, { target: { value: '19:45' } });

    await user.click(
      screen.getByRole('button', {
        name: /Áp dụng khung giờ cho tất cả các buổi/i,
      }),
    );

    const cards = screen.getAllByTestId('schedule-slot-card');
    for (const card of cards) {
      expect(within(card).getByLabelText(/Giờ bắt đầu/i)).toHaveValue('18:30');
      expect(within(card).getByLabelText(/Giờ kết thúc/i)).toHaveValue('19:45');
    }
  });

  it('displays odd-week A/B templates via resolveWorkoutForDate and renders both Tuần A and Tuần B Google Calendar deep links', () => {
    const state = createInitialState('2026-12-21');
    // Odd week relative to anchor 2026-12-21 (Monday 2026-12-28)
    vi.setSystemTime(new Date(2026, 11, 28, 9, 0, 0));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    renderScheduleTab();

    const cards = screen.getAllByTestId('schedule-slot-card');
    expect(cards).toHaveLength(3);
    // On odd week, Monday (slot 1, base fb_a) resolves to Full Body B; Wednesday (slot 2, base fb_b) resolves to Full Body A
    expect(within(cards[0]).getByText('Full Body B')).toBeInTheDocument();
    expect(within(cards[1]).getByText('Full Body A')).toBeInTheDocument();

    // First slot has both Tuần A and Tuần B + Google Lịch deep links with INTERVAL=2 anchored accurately
    const weekALink = within(cards[0]).getByRole('link', {
      name: /\+ Google Lịch.*Tuần A/i,
    });
    const weekBLink = within(cards[0]).getByRole('link', {
      name: /\+ Google Lịch.*Tuần B/i,
    });

    expect(weekALink).toHaveAttribute('target', '_blank');
    expect(weekALink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(weekBLink).toHaveAttribute('target', '_blank');
    expect(weekBLink).toHaveAttribute('rel', 'noopener noreferrer');

    const urlA = new URL(weekALink.getAttribute('href')!);
    const urlB = new URL(weekBLink.getAttribute('href')!);
    expect(urlA.searchParams.get('recur')).toBe('RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO');
    expect(urlB.searchParams.get('recur')).toBe('RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO');
    // Week A anchor Monday is 2026-12-21; Week B anchor Monday is 2026-12-28
    expect(urlA.searchParams.get('dates')).toContain('20261221T');
    expect(urlB.searchParams.get('dates')).toContain('20261228T');
    expect(urlA.searchParams.get('text')).toContain('Full Body A');
    expect(urlB.searchParams.get('text')).toContain('Full Body B');
  });

  it('renders Google Calendar .ics download, import link, sub-calendar tip, and Notification fallback when unsupported', () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 21, 9, 0, 0));
    // @ts-expect-error simulate unsupported Notification API
    delete window.Notification;

    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    const createObjectUrlSpy = vi.fn().mockReturnValue('blob:bk-gym-ics');
    const revokeObjectUrlSpy = vi.fn();
    URL.createObjectURL = createObjectUrlSpy;
    URL.revokeObjectURL = revokeObjectUrlSpy;
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      renderScheduleTab();

      const downloadBtn = screen.getByRole('button', {
        name: /Tải file lịch cho Google Lịch \(\.ics\)/i,
      });
      expect(downloadBtn).toBeInTheDocument();

      const importLink = screen.getByRole('link', {
        name: /Nhập vào Google Calendar|Mở trang nhập Google Calendar/i,
      });
      expect(importLink).toHaveAttribute('href', GOOGLE_CALENDAR_IMPORT_URL);
      expect(importLink).toHaveAttribute('target', '_blank');
      expect(importLink).toHaveAttribute('rel', 'noopener noreferrer');

      expect(screen.getByText(/Tập Gym/i)).toBeInTheDocument();
      expect(
        screen.getByText(/Trình duyệt này chưa hỗ trợ thông báo/i),
      ).toBeInTheDocument();

      fireEvent.click(downloadBtn);

      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      const blobArg = createObjectUrlSpy.mock.calls[0][0] as Blob;
      expect(blobArg).toBeInstanceOf(Blob);
      expect(blobArg.type).toBe('text/calendar;charset=utf-8');
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      // Deferred revocation so iOS Safari does not abort download
      expect(revokeObjectUrlSpy).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1000);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:bk-gym-ics');
    } finally {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });

  it('rejects invalid time ranges in apply-to-all and per-slot updates with rose role="alert"', async () => {
    const user = userEvent.setup();
    renderScheduleTab();

    const defaultStart = screen.getByLabelText(/Giờ bắt đầu mặc định/i);
    const defaultEnd = screen.getByLabelText(/Giờ kết thúc mặc định/i);
    fireEvent.change(defaultStart, { target: { value: '19:00' } });
    fireEvent.change(defaultEnd, { target: { value: '18:00' } });
    await user.click(
      screen.getByRole('button', {
        name: /Áp dụng khung giờ cho tất cả các buổi/i,
      }),
    );

    const defaultAlert = screen.getByRole('alert');
    expect(defaultAlert).toHaveTextContent(/Giờ kết thúc phải sau giờ bắt đầu/i);
    expect(defaultAlert.className).toContain('text-rose-');

    const firstCard = screen.getAllByTestId('schedule-slot-card')[0];
    expect(within(firstCard).getByLabelText(/Giờ bắt đầu/i)).toHaveValue('17:00');
    expect(within(firstCard).getByLabelText(/Giờ kết thúc/i)).toHaveValue('18:00');

    // Per-slot invalid time range
    fireEvent.change(within(firstCard).getByLabelText(/Giờ bắt đầu/i), {
      target: { value: '20:00' },
    });
    const slotAlert = within(firstCard).getByRole('alert');
    expect(slotAlert).toHaveTextContent(/Giờ kết thúc phải sau giờ bắt đầu/i);
    expect(slotAlert.className).toContain('text-rose-');
    expect(within(firstCard).getByLabelText(/Giờ bắt đầu/i)).toHaveValue('17:00');
  });

  it('requests notification permission and toggles browser notifications when supported', async () => {
    const user = userEvent.setup();
    const requestPermissionMock = vi.fn().mockResolvedValue('granted');
    class MockNotification {
      static permission: NotificationPermission = 'default';
      static requestPermission = requestPermissionMock;
    }
    window.Notification = MockNotification as unknown as typeof Notification;

    renderScheduleTab();

    const notifySwitch = screen.getByRole('switch', {
      name: /Nhắc lịch trên trình duyệt/i,
    });
    expect(notifySwitch).toHaveAttribute('aria-checked', 'false');

    MockNotification.permission = 'granted';
    await user.click(notifySwitch);

    expect(requestPermissionMock).toHaveBeenCalledTimes(1);
    expect(notifySwitch).toHaveAttribute('aria-checked', 'true');
  });

  it('renders WorkoutRunner when activeWorkoutId is provided', () => {
    renderScheduleTab({ activeWorkoutId: 'fb_a' });

    expect(screen.getByText('Full Body A')).toBeInTheDocument();
    expect(
      screen.getByText('Squat tạ đòn (Barbell Back Squat)'),
    ).toBeInTheDocument();
  });

  it('toggles "Tạm hoãn tuần này (Bận / Đi chơi)" switch and persists pausedWeekMondays', async () => {
    const user = userEvent.setup();
    renderScheduleTab();

    const pauseSwitch = screen.getByRole('switch', {
      name: /Tạm hoãn tuần này/i,
    });
    expect(pauseSwitch).toHaveAttribute('aria-checked', 'false');

    await user.click(pauseSwitch);
    expect(pauseSwitch).toHaveAttribute('aria-checked', 'true');
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.schedule.pausedWeekMondays).toEqual(['2026-12-21']);

    await user.click(pauseSwitch);
    expect(pauseSwitch).toHaveAttribute('aria-checked', 'false');
    const restored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(restored.schedule.pausedWeekMondays).toEqual([]);
  });
});

describe('WorkoutRunner', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders bilingual exercise names, collapsible warm-up checklist, previous history, and allows inline exercise swap', async () => {
    const user = userEvent.setup();
    const state = createInitialState('2026-12-21');
    state.workoutHistory = [
      {
        id: 'prev-1',
        date: '2026-12-18',
        templateId: 'fb_a',
        title: 'Full Body A',
        durationMinutes: 50,
        totalVolumeKg: 1200,
        completedAt: '2026-12-18T18:00:00.000Z',
        exercises: [
          {
            exerciseId: 'barbell_squat',
            exerciseName: 'Squat tạ đòn',
            sets: [
              { setNumber: 1, weightKg: 60, reps: 10, done: true },
              { setNumber: 2, weightKg: 65, reps: 8, done: true },
            ],
          },
        ],
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    renderWorkoutRunner({ templateId: 'fb_a' });

    expect(
      screen.getByText('Squat tạ đòn (Barbell Back Squat)'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Đẩy ngực ngang tạ đòn (Barbell Bench Press)'),
    ).toBeInTheDocument();

    // Previous session weight/reps shown
    expect(screen.getByText(/65 kg × 8 rep/i)).toBeInTheDocument();

    // Collapsible warm-up checklist
    const warmupToggle = screen.getByRole('button', {
      name: /Khởi động trước buổi tập/i,
    });
    expect(screen.queryByText(WARMUP_CHECKLIST[0])).not.toBeInTheDocument();
    await user.click(warmupToggle);
    expect(screen.getByText(WARMUP_CHECKLIST[0])).toBeInTheDocument();

    // Swap first exercise (barbell_squat -> goblet_squat)
    const exerciseCards = screen.getAllByTestId('workout-exercise-card');
    await user.click(
      within(exerciseCards[0]).getByRole('button', { name: /Đổi bài tập/i }),
    );
    await user.click(
      within(exerciseCards[0]).getByRole('button', {
        name: /Goblet Squat tạ đơn \(Goblet Squat\)/i,
      }),
    );

    expect(
      screen.getByText('Goblet Squat tạ đơn (Goblet Squat)'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Squat tạ đòn (Barbell Back Squat)'),
    ).not.toBeInTheDocument();
  });

  it('calls unlockAudio on set tick, runs sticky rest timer with controls, chimes at 00:00, and submits computed totalVolumeKg on finish', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 21, 17, 0, 0));

    const unlockSpy = vi
      .spyOn(audioChime, 'unlockAudio')
      .mockImplementation(() => {});
    const chimeSpy = vi
      .spyOn(audioChime, 'playRestCompleteChime')
      .mockImplementation(() => {});

    const onFinish = vi.fn();
    renderWorkoutRunner({ templateId: 'fb_a', onFinish });

    const exerciseCards = screen.getAllByTestId('workout-exercise-card');
    const firstCard = exerciseCards[0];

    // Enter 60 kg x 10 reps on set 1 and 60 kg x 8 reps on set 2
    const weightInputs = within(firstCard).getAllByLabelText(/Mức tạ \(kg\)/i);
    const repInputs = within(firstCard).getAllByLabelText(/Số rep/i);
    const tickButtons = within(firstCard).getAllByRole('button', {
      name: /Hoàn thành set/i,
    });

    fireEvent.change(weightInputs[0], { target: { value: '60' } });
    fireEvent.change(repInputs[0], { target: { value: '10' } });
    fireEvent.change(weightInputs[1], { target: { value: '60' } });
    fireEvent.change(repInputs[1], { target: { value: '8' } });

    // Tick set 1 -> calls unlockAudio and opens sticky rest timer (default 90s = 01:30)
    fireEvent.click(tickButtons[0]);
    expect(unlockSpy).toHaveBeenCalledTimes(1);

    const timerBar = screen.getByTestId('rest-timer-bar');
    expect(within(timerBar).getByText('01:30')).toBeInTheDocument();

    // Test +15s and -15s and Tạm dừng
    fireEvent.click(within(timerBar).getByRole('button', { name: '+15s' }));
    expect(within(timerBar).getByText('01:45')).toBeInTheDocument();

    fireEvent.click(within(timerBar).getByRole('button', { name: '-15s' }));
    expect(within(timerBar).getByText('01:30')).toBeInTheDocument();

    fireEvent.click(within(timerBar).getByRole('button', { name: 'Tạm dừng' }));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(within(timerBar).getByText('01:30')).toBeInTheDocument();

    fireEvent.click(within(timerBar).getByRole('button', { name: 'Tiếp tục' }));
    act(() => {
      vi.advanceTimersByTime(90_000);
    });
    expect(within(timerBar).getByText('00:00')).toBeInTheDocument();
    expect(chimeSpy).toHaveBeenCalledTimes(1);

    // Dismiss timer with Bỏ qua
    fireEvent.click(within(timerBar).getByRole('button', { name: 'Bỏ qua' }));
    expect(screen.queryByTestId('rest-timer-bar')).not.toBeInTheDocument();

    // Tick set 2 as well (volume = 60*10 + 60*8 = 1080 kg)
    fireEvent.click(tickButtons[1]);
    expect(unlockSpy).toHaveBeenCalledTimes(2);

    // Finish workout
    fireEvent.click(
      screen.getByRole('button', { name: /Hoàn thành buổi tập/i }),
    );

    expect(onFinish).toHaveBeenCalledTimes(1);
    const record = onFinish.mock.calls[0][0] as WorkoutRecord;
    expect(record.templateId).toBe('fb_a');
    expect(record.totalVolumeKg).toBe(1080);
    expect(record.exercises[0].sets[0].done).toBe(true);
    expect(record.exercises[0].sets[1].done).toBe(true);
    expect(record.exercises[0].sets[2].done).toBe(false);
  });

  it('flags a new PR badge when ticking a set heavier than previous history', async () => {
    const user = userEvent.setup();
    const state = createInitialState('2026-12-21');
    state.workoutHistory = [
      {
        id: 'prev-pr-check',
        date: '2026-12-18',
        templateId: 'fb_a',
        title: 'Full Body A',
        durationMinutes: 45,
        totalVolumeKg: 900,
        completedAt: '2026-12-18T18:00:00.000Z',
        exercises: [
          {
            exerciseId: 'barbell_squat',
            exerciseName: 'Squat tạ đòn',
            sets: [{ setNumber: 1, weightKg: 60, reps: 8, done: true }],
          },
        ],
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    renderWorkoutRunner({ templateId: 'fb_a' });

    const firstCard = screen.getAllByTestId('workout-exercise-card')[0];
    expect(
      within(firstCard).queryByText(/Kỷ lục mới \(PR\)/i),
    ).not.toBeInTheDocument();

    const weightInputs = within(firstCard).getAllByLabelText(/Mức tạ \(kg\)/i);
    const tickButtons = within(firstCard).getAllByRole('button', {
      name: /Hoàn thành set/i,
    });

    await user.clear(weightInputs[0]);
    await user.type(weightInputs[0], '70');
    await user.click(tickButtons[0]);

    expect(
      within(firstCard).getByText(/Kỷ lục mới \(PR\)/i),
    ).toBeInTheDocument();
  });

  it('resets done state and resets weight/reps (or loads target prevPerf) when swapping an exercise after ticking sets', async () => {
    const user = userEvent.setup();
    const state = createInitialState('2026-12-21');
    state.workoutHistory = [
      {
        id: 'prev-leg-press',
        date: '2026-12-18',
        templateId: 'fb_compact_b',
        title: 'Full Body Rút Gọn B',
        durationMinutes: 40,
        totalVolumeKg: 960,
        completedAt: '2026-12-18T18:00:00.000Z',
        exercises: [
          {
            exerciseId: 'leg_press',
            exerciseName: 'Đạp đùi máy',
            sets: [{ setNumber: 1, weightKg: 80, reps: 12, done: true }],
          },
        ],
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    const onFinish = vi.fn();
    renderWorkoutRunner({ templateId: 'fb_a', onFinish });

    let firstCard = screen.getAllByTestId('workout-exercise-card')[0];
    const weightInputs = within(firstCard).getAllByLabelText(/Mức tạ \(kg\)/i);
    const repInputs = within(firstCard).getAllByLabelText(/Số rep/i);
    const tickButtons = within(firstCard).getAllByRole('button', {
      name: /Hoàn thành set/i,
    });

    await user.clear(weightInputs[0]);
    await user.type(weightInputs[0], '65');
    await user.clear(repInputs[0]);
    await user.type(repInputs[0], '12');
    await user.click(tickButtons[0]);
    expect(tickButtons[0]).toHaveAttribute('aria-pressed', 'true');

    // Swap to Goblet Squat (no prior history) -> resets done: false, weightKg: 0, reps: 8 (from '8–12')
    await user.click(
      within(firstCard).getByRole('button', { name: /Đổi bài tập/i }),
    );
    await user.click(
      within(firstCard).getByRole('button', {
        name: /Goblet Squat tạ đơn \(Goblet Squat\)/i,
      }),
    );

    firstCard = screen.getAllByTestId('workout-exercise-card')[0];
    const swappedWeightInputs =
      within(firstCard).getAllByLabelText(/Mức tạ \(kg\)/i);
    const swappedRepInputs = within(firstCard).getAllByLabelText(/Số rep/i);
    const swappedTickButtons = within(firstCard).getAllByRole('button', {
      name: /Hoàn thành set/i,
    });

    expect(swappedWeightInputs[0]).toHaveValue(0);
    expect(swappedRepInputs[0]).toHaveValue(8);
    expect(swappedTickButtons[0]).toHaveAttribute('aria-pressed', 'false');

    // Now swap to Leg Press (has prior history: 80 kg x 12) -> pre-fills 80 kg x 12 and stays unticked
    await user.click(
      within(firstCard).getByRole('button', { name: /Đổi bài tập/i }),
    );
    await user.click(
      within(firstCard).getByRole('button', {
        name: /Đạp đùi máy \(Leg Press\)/i,
      }),
    );

    firstCard = screen.getAllByTestId('workout-exercise-card')[0];
    expect(
      within(firstCard).getAllByLabelText(/Mức tạ \(kg\)/i)[0],
    ).toHaveValue(80);
    expect(within(firstCard).getAllByLabelText(/Số rep/i)[0]).toHaveValue(12);
    expect(
      within(firstCard).getAllByRole('button', { name: /Hoàn thành set/i })[0],
    ).toHaveAttribute('aria-pressed', 'false');

    // Finishing without re-ticking yields totalVolumeKg === 0
    await user.click(
      screen.getByRole('button', { name: /Hoàn thành buổi tập/i }),
    );
    expect(onFinish).toHaveBeenCalledWith(
      expect.objectContaining({ totalVolumeKg: 0 }),
    );
  });

  it('ignores undone sets in workoutHistory so an undone 100 kg set does not pre-fill 100 kg or block a real 60 kg PR', async () => {
    const user = userEvent.setup();
    const state = createInitialState('2026-12-21');
    state.workoutHistory = [
      {
        id: 'older-done-session',
        date: '2026-12-16',
        templateId: 'fb_a',
        title: 'Full Body A',
        durationMinutes: 45,
        totalVolumeKg: 500,
        completedAt: '2026-12-16T18:00:00.000Z',
        exercises: [
          {
            exerciseId: 'barbell_squat',
            exerciseName: 'Squat tạ đòn',
            sets: [{ setNumber: 1, weightKg: 50, reps: 10, done: true }],
          },
        ],
      },
      {
        id: 'newer-undone-session',
        date: '2026-12-19',
        templateId: 'fb_a',
        title: 'Full Body A',
        durationMinutes: 40,
        totalVolumeKg: 0,
        completedAt: '2026-12-19T18:00:00.000Z',
        exercises: [
          {
            exerciseId: 'barbell_squat',
            exerciseName: 'Squat tạ đòn',
            sets: [{ setNumber: 1, weightKg: 100, reps: 10, done: false }],
          },
        ],
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    renderWorkoutRunner({ templateId: 'fb_a' });

    const firstCard = screen.getAllByTestId('workout-exercise-card')[0];
    const weightInputs = within(firstCard).getAllByLabelText(/Mức tạ \(kg\)/i);

    // Should pre-fill from older completed set (50 kg), NOT the undone 100 kg set
    expect(weightInputs[0]).toHaveValue(50);
    expect(within(firstCard).queryByText(/100 kg/i)).not.toBeInTheDocument();

    // Lifting 60 kg beats completed best of 50 kg -> triggers PR badge
    const tickButtons = within(firstCard).getAllByRole('button', {
      name: /Hoàn thành set/i,
    });
    await user.clear(weightInputs[0]);
    await user.type(weightInputs[0], '60');
    await user.click(tickButtons[0]);

    expect(
      within(firstCard).getByText(/Kỷ lục mới \(PR\)/i),
    ).toBeInTheDocument();
  });

  it('catches up wall-clock rest timer immediately on visibilitychange and adds safe-area bottom padding', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 21, 17, 0, 0));
    vi.spyOn(audioChime, 'unlockAudio').mockImplementation(() => {});
    const chimeSpy = vi
      .spyOn(audioChime, 'playRestCompleteChime')
      .mockImplementation(() => {});

    const { container } = renderWorkoutRunner({ templateId: 'fb_a' });
    const firstCard = screen.getAllByTestId('workout-exercise-card')[0];
    const tickButtons = within(firstCard).getAllByRole('button', {
      name: /Hoàn thành set/i,
    });

    fireEvent.click(tickButtons[0]);
    expect(container.firstElementChild?.className).toContain(
      'pb-[calc(11rem+env(safe-area-inset-bottom,0px))]',
    );
    expect(within(screen.getByTestId('rest-timer-bar')).getByText('01:30')).toBeInTheDocument();

    // Simulate phone locked for 95s without running interval callbacks
    vi.setSystemTime(new Date(2026, 11, 21, 17, 1, 35));
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      configurable: true,
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(
      within(screen.getByTestId('rest-timer-bar')).getByText('00:00'),
    ).toBeInTheDocument();
    expect(chimeSpy).toHaveBeenCalledTimes(1);
  });

  it('ignores done sets with 0 reps when computing bestWeightKg for PR badges', async () => {
    const user = userEvent.setup();
    const state = createInitialState('2026-12-21');
    state.workoutHistory = [
      {
        id: 'zero-rep-session',
        date: '2026-12-18',
        templateId: 'fb_a',
        title: 'Full Body A',
        durationMinutes: 40,
        totalVolumeKg: 0,
        completedAt: '2026-12-18T18:00:00.000Z',
        exercises: [
          {
            exerciseId: 'barbell_squat',
            exerciseName: 'Squat tạ đòn',
            sets: [
              { setNumber: 1, weightKg: 50, reps: 8, done: true },
              { setNumber: 2, weightKg: 100, reps: 0, done: true },
            ],
          },
        ],
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    renderWorkoutRunner({ templateId: 'fb_a' });

    const firstCard = screen.getAllByTestId('workout-exercise-card')[0];
    const weightInputs = within(firstCard).getAllByLabelText(/Mức tạ \(kg\)/i);
    const repInputs = within(firstCard).getAllByLabelText(/Số rep/i);
    const tickButtons = within(firstCard).getAllByRole('button', {
      name: /Hoàn thành set/i,
    });

    await user.clear(weightInputs[0]);
    await user.type(weightInputs[0], '60');
    await user.clear(repInputs[0]);
    await user.type(repInputs[0], '8');
    await user.click(tickButtons[0]);

    expect(
      within(firstCard).getByText(/Kỷ lục mới \(PR\)/i),
    ).toBeInTheDocument();
  });
});
