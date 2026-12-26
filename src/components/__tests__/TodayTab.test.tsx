import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppStateProvider } from '../../context/AppStateContext';
import { FOODS } from '../../data/foods';
import { useBrowserReminders } from '../../hooks/useBrowserReminders';
import { createInitialState } from '../../lib/storage';
import { STORAGE_KEY } from '../../types/domain';
import { Layout } from '../Layout';
import { TodayTab } from '../TodayTab';

function renderTodayTab(
  onStartWorkout = vi.fn(),
  onNavigateTab = vi.fn(),
) {
  return {
    onStartWorkout,
    onNavigateTab,
    ...render(
      <AppStateProvider>
        <TodayTab
          onStartWorkout={onStartWorkout}
          onNavigateTab={onNavigateTab}
        />
      </AppStateProvider>,
    ),
  };
}

describe('TodayTab', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    // Monday 2026-12-21 09:00 local time (workout day in default 3-day Mon/Wed/Fri split)
    vi.setSystemTime(new Date(2026, 11, 21, 9, 0, 0));
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders current phase, week progress, today workout title, and calls onStartWorkout', async () => {
    const user = userEvent.setup();
    const { onStartWorkout } = renderTodayTab();

    expect(screen.getByText(/Giai đoạn 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Tuần 1\/52/i)).toBeInTheDocument();
    expect(screen.getByText('Full Body A')).toBeInTheDocument();
    expect(
      screen.getByText('Squat tạ đòn (Barbell Back Squat)'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Đẩy ngực ngang tạ đòn (Barbell Bench Press)'),
    ).toBeInTheDocument();

    const startBtn = screen.getByRole('button', { name: /Bắt đầu tập/i });
    await user.click(startBtn);
    expect(onStartWorkout).toHaveBeenCalledWith('fb_a');
  });

  it('uses resolved templateId on odd-week A/B swap instead of slot.templateId', async () => {
    const user = userEvent.setup();
    const state = createInitialState('2026-12-21');
    // Set today to Monday of next week (2026-12-28) -> odd week relative to anchor 2026-12-21
    vi.setSystemTime(new Date(2026, 11, 28, 9, 0, 0));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    const { onStartWorkout } = renderTodayTab();

    expect(screen.getByText(/Tuần 2\/52/i)).toBeInTheDocument();
    expect(screen.getByText('Full Body B')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Bắt đầu tập/i }));
    expect(onStartWorkout).toHaveBeenCalledWith('fb_b');
  });

  it('shows recovery checklist on rest days instead of start workout button', () => {
    // Sunday 2026-12-27 is a rest day in default Mon/Wed/Fri split
    vi.setSystemTime(new Date(2026, 11, 27, 9, 0, 0));
    const state = createInitialState('2026-12-21');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    renderTodayTab();

    expect(screen.getByText(/Ngày nghỉ hồi phục/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Bắt đầu tập/i }),
    ).not.toBeInTheDocument();
  });

  it('shows 4-state nutrition status with macro progress bars and quick catch-up buttons excluding home foods', async () => {
    const user = userEvent.setup();
    renderTodayTab();

    expect(screen.getByText('Chưa đủ chất')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: /Calo/i })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: /Đạm/i })).toBeInTheDocument();

    const catchUpSection = screen.getByTestId('quick-catchup-section');
    const catchUpButtons = within(catchUpSection).getAllByRole('button');
    expect(catchUpButtons.length).toBeGreaterThanOrEqual(2);
    expect(catchUpButtons.length).toBeLessThanOrEqual(3);

    const homeFoodNames = FOODS.filter((f) => f.context === 'home').map(
      (f) => f.name,
    );
    for (const btn of catchUpButtons) {
      for (const homeName of homeFoodNames) {
        expect(btn.textContent).not.toContain(homeName);
      }
    }

    expect(screen.getByTestId('consumed-calories')).toHaveTextContent(/^0\s*\//);
    expect(screen.getByTestId('consumed-protein')).toHaveTextContent(/^0\s*\//);

    await user.click(catchUpButtons[0]);

    expect(screen.getByTestId('consumed-calories').textContent).not.toMatch(
      /^0\s*\//,
    );
    expect(screen.getByTestId('consumed-protein').textContent).not.toMatch(
      /^0\s*\//,
    );
  });

  it('increments daily water intake and shows gentle advisory when sleep is under 6 hours', async () => {
    const user = userEvent.setup();
    renderTodayTab();

    expect(screen.getByTestId('water-display')).toHaveTextContent(
      '0 / 2750 ml',
    );
    await user.click(screen.getByRole('button', { name: '+250 ml' }));
    expect(screen.getByTestId('water-display')).toHaveTextContent(
      '250 / 2750 ml',
    );

    const sleepInput = screen.getByLabelText(/Giờ ngủ đêm qua/i);
    await user.clear(sleepInput);
    await user.type(sleepInput, '5.5');

    expect(
      screen.getByText(/giảm nhẹ mức tạ|giảm cường độ/i),
    ).toBeInTheDocument();
  });

  it('renders phase-advance banner when due and handles Chuyển ngay and Để sau', async () => {
    const user = userEvent.setup();
    const state = createInitialState('2026-11-23');
    // 2026-12-21 is Week 5 relative to 2026-11-23 -> Phase 2 prompt is due
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    renderTodayTab();

    expect(
      screen.getByText(/Giai đoạn 2: Xây nền sức mạnh & cơ bắp/i),
    ).toBeInTheDocument();
    const moveNowBtn = screen.getByRole('button', { name: 'Chuyển ngay' });
    const laterBtn = screen.getByRole('button', { name: 'Để sau' });
    expect(moveNowBtn).toBeInTheDocument();
    expect(laterBtn).toBeInTheDocument();

    await user.click(laterBtn);
    expect(
      screen.queryByRole('button', { name: 'Chuyển ngay' }),
    ).not.toBeInTheDocument();

    // Re-test Chuyển ngay on a fresh render without dismissal
    cleanup();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    renderTodayTab();

    await user.click(screen.getByRole('button', { name: 'Chuyển ngay' }));
    expect(screen.getByText(/Giai đoạn 2/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Chuyển ngay' }),
    ).not.toBeInTheDocument();
  });
});

describe('Layout', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders all 4 Vietnamese tabs and invokes onChangeTab', async () => {
    const user = userEvent.setup();
    const onChangeTab = vi.fn();

    render(
      <Layout activeTab="today" onChangeTab={onChangeTab}>
        <div>Nội dung chính</div>
      </Layout>,
    );

    expect(screen.getByText('Nội dung chính')).toBeInTheDocument();
    expect(screen.getByRole('main').className).toContain(
      'env(safe-area-inset-top',
    );
    const desktopNav = screen.getByRole('navigation', {
      name: 'Điều hướng chính',
    });
    expect(
      within(desktopNav).getByRole('button', { name: 'Hôm nay' }),
    ).toHaveAttribute('aria-current', 'page');

    await user.click(
      within(desktopNav).getByRole('button', { name: 'Ăn uống' }),
    );
    expect(onChangeTab).toHaveBeenCalledWith('nutrition');

    const mobileNav = screen.getByRole('navigation', {
      name: 'Điều hướng di động',
    });
    await user.click(
      within(mobileNav).getByRole('button', { name: 'Tiến độ' }),
    );
    expect(onChangeTab).toHaveBeenCalledWith('progress');
  });
});

describe('audioChime', () => {
  const originalAudioContext = window.AudioContext;
  const originalVibrate = navigator.vibrate;

  afterEach(() => {
    window.AudioContext = originalAudioContext;
    Object.defineProperty(navigator, 'vibrate', {
      value: originalVibrate,
      configurable: true,
    });
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it('no-ops gracefully without AudioContext and unlocks + plays double-beep when available', async () => {
    const vibrateMock = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', {
      value: vibrateMock,
      configurable: true,
    });

    // Without AudioContext
    // @ts-expect-error testing missing AudioContext
    delete window.AudioContext;
    const modNoAudio = await import('../../lib/audioChime');
    expect(() => modNoAudio.unlockAudio()).not.toThrow();
    expect(() => modNoAudio.playRestCompleteChime()).not.toThrow();
    expect(vibrateMock).toHaveBeenCalledWith([120, 60, 120]);

    vi.resetModules();

    const startMock = vi.fn();
    const stopMock = vi.fn();
    const resumeMock = vi.fn().mockResolvedValue(undefined);
    const FakeAudioContext = vi.fn(() => ({
      state: 'suspended',
      currentTime: 0,
      destination: {},
      resume: resumeMock,
      createOscillator: vi.fn(() => ({
        type: 'sine',
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: startMock,
        stop: stopMock,
        onended: null,
      })),
      createGain: vi.fn(() => ({
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      })),
    }));
    window.AudioContext = FakeAudioContext as unknown as typeof AudioContext;

    const modWithAudio = await import('../../lib/audioChime');
    // playRestCompleteChime before unlockAudio must NOT instantiate AudioContext
    modWithAudio.playRestCompleteChime();
    expect(FakeAudioContext).not.toHaveBeenCalled();

    modWithAudio.unlockAudio();
    expect(FakeAudioContext).toHaveBeenCalledTimes(1);
    expect(resumeMock).toHaveBeenCalled();

    modWithAudio.playRestCompleteChime();
    expect(startMock).toHaveBeenCalledTimes(2);
    expect(stopMock).toHaveBeenCalledTimes(2);
  });
});

describe('useBrowserReminders', () => {
  const originalNotification = window.Notification;

  afterEach(() => {
    cleanup();
    if (originalNotification) {
      window.Notification = originalNotification;
    } else {
      // @ts-expect-error cleanup test mock
      delete window.Notification;
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('schedules deduplicated reminders 30m and 10m before today workout when granted', () => {
    vi.useFakeTimers();
    // Monday 2026-12-21 16:00 local time; default workout starts at 17:00
    vi.setSystemTime(new Date(2026, 11, 21, 16, 0, 0));

    const notificationSpy = vi.fn();
    class MockNotification {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn().mockResolvedValue('granted');
      constructor(title: string, options?: NotificationOptions) {
        notificationSpy(title, options);
      }
    }
    window.Notification = MockNotification as unknown as typeof Notification;

    const state = createInitialState('2026-12-21');

    function Harness({ tick }: { tick: number }) {
      const reminders = useBrowserReminders(state.schedule, true, '2026-12-21');
      return (
        <span data-testid="reminder-status">
          {reminders.permission}:{tick}
        </span>
      );
    }

    const { rerender } = render(<Harness tick={1} />);
    expect(screen.getByTestId('reminder-status')).toHaveTextContent('granted:1');

    // Advance 30 minutes -> 16:30 (30m before 17:00)
    act(() => {
      vi.advanceTimersByTime(30 * 60_000);
    });
    expect(notificationSpy).toHaveBeenCalledTimes(1);
    expect(notificationSpy.mock.calls[0][1]?.body).toContain('30 phút');

    // Rerender should NOT duplicate the already-fired 30m reminder
    rerender(<Harness tick={2} />);
    expect(notificationSpy).toHaveBeenCalledTimes(1);

    // Advance 20 more minutes -> 16:50 (10m before 17:00)
    act(() => {
      vi.advanceTimersByTime(20 * 60_000);
    });
    expect(notificationSpy).toHaveBeenCalledTimes(2);
    expect(notificationSpy.mock.calls[1][1]?.body).toContain('10 phút');
  });
});
