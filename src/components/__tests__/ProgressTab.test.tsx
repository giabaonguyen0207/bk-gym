import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, AppErrorBoundary } from '../../App';
import { AppStateProvider } from '../../context/AppStateContext';
import { GOOGLE_CALENDAR_IMPORT_URL } from '../../lib/calendarExporter';
import { createInitialState, exportBackupJson } from '../../lib/storage';
import { STORAGE_KEY, type AppState } from '../../types/domain';
import { ProgressTab } from '../ProgressTab';

function renderProgressTab() {
  return render(
    <AppStateProvider>
      <ProgressTab />
    </AppStateProvider>,
  );
}

function readStoredState(): AppState {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    throw new Error('Expected AppState in localStorage');
  }
  return JSON.parse(raw) as AppState;
}

describe('ProgressTab', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.add('dark');
    vi.useFakeTimers({ toFake: ['Date'] });
    // Monday 2026-12-21 09:00 local time
    vi.setSystemTime(new Date(2026, 11, 21, 9, 0, 0));
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    document.documentElement.classList.add('dark');
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('logs a new morning weight, updates SVG chart dots, and updates currentWeightKg and daily targets', async () => {
    const user = userEvent.setup();
    renderProgressTab();

    // Default 55kg lean bulk -> 2480 kcal, 105g protein
    expect(screen.getByTestId('progress-target-calories')).toHaveTextContent(
      '2480 kcal',
    );
    expect(screen.getByTestId('progress-target-protein')).toHaveTextContent(
      '105g',
    );
    expect(screen.queryAllByTestId('weight-chart-dot')).toHaveLength(0);

    const dateInput = screen.getByLabelText(/Ngày cân/i);
    const weightInput = screen.getByLabelText(/Cân nặng \(kg\)/i);
    await user.clear(dateInput);
    await user.type(dateInput, '2026-12-21');
    await user.clear(weightInput);
    await user.type(weightInput, '60');
    await user.click(screen.getByRole('button', { name: /Lưu cân nặng/i }));

    // SVG chart now has 1 plotted weigh-in dot
    const dots = screen.getAllByTestId('weight-chart-dot');
    expect(dots).toHaveLength(1);
    expect(screen.getByRole('img', { name: /Biểu đồ cân nặng/i })).toBeInTheDocument();
    expect(screen.getByText(/Cân nặng thực tế/i)).toBeInTheDocument();

    // Stored profile.currentWeightKg updated to 60 and targets recalculated (60kg -> 2550 kcal, 114g protein)
    const stored = readStoredState();
    expect(stored.profile.currentWeightKg).toBe(60);
    expect(stored.weightLogs).toEqual([{ date: '2026-12-21', weightKg: 60 }]);
    expect(screen.getByTestId('progress-target-calories')).toHaveTextContent(
      '2550 kcal',
    );
    expect(screen.getByTestId('progress-target-protein')).toHaveTextContent(
      '114g',
    );

    // Deleting the weight log reverts currentWeightKg back to startWeightKg (55)
    await user.click(
      screen.getByRole('button', { name: /Xóa cân nặng ngày 2026-12-21/i }),
    );
    expect(screen.queryAllByTestId('weight-chart-dot')).toHaveLength(0);
    expect(readStoredState().profile.currentWeightKg).toBe(55);

    // Logging 2 points draws the actual trend polyline in SVG
    await user.clear(dateInput);
    await user.type(dateInput, '2026-12-21');
    await user.clear(weightInput);
    await user.type(weightInput, '55.5');
    await user.click(screen.getByRole('button', { name: /Lưu cân nặng/i }));

    await user.clear(dateInput);
    await user.type(dateInput, '2026-12-28');
    await user.clear(weightInput);
    await user.type(weightInput, '56.2');
    await user.click(screen.getByRole('button', { name: /Lưu cân nặng/i }));

    expect(screen.getAllByTestId('weight-chart-dot')).toHaveLength(2);
    expect(screen.getByTestId('weight-actual-line')).toBeInTheDocument();
    expect(screen.getByTestId('weight-goal-line')).toBeInTheDocument();
  });

  it('switches phase and goalMode and handles deload banner completion', async () => {
    const user = userEvent.setup();
    const seeded = createInitialState('2026-10-05');
    // Phase 3 after 6+ weeks since abAnchorWeekMonday (2026-10-05 -> 2026-12-21 is 11 weeks)
    seeded.schedule.currentPhase = 3;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));

    renderProgressTab();

    // Deload banner is visible in Phase 3 after >= 6 weeks
    expect(screen.getByText(/Gợi ý tuần Deload/i)).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: /Đã hoàn thành tuần Deload/i }),
    );
    expect(screen.queryByText(/Gợi ý tuần Deload/i)).not.toBeInTheDocument();
    expect(readStoredState().schedule.lastDeloadWeekMonday).toBe('2026-12-21');

    // Switch to Phase 2
    await user.click(
      screen.getByRole('button', { name: /Áp dụng giai đoạn 2/i }),
    );
    expect(readStoredState().schedule.currentPhase).toBe(2);
    expect(readStoredState().schedule.sessionsPerWeek).toBe(4);

    // Switch goalMode to mini_cut (-250 kcal vs +250 kcal -> -500 kcal difference)
    const leanBulkBtn = screen.getByRole('button', { name: /Lean Bulk/i });
    const miniCutBtn = screen.getByRole('button', { name: /Mini-Cut/i });
    expect(leanBulkBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(miniCutBtn);
    expect(miniCutBtn).toHaveAttribute('aria-pressed', 'true');
    expect(readStoredState().profile.goalMode).toBe('mini_cut');
  });

  it('shows Vietnamese error on invalid JSON backup without altering state, and requires confirmation for valid backup', async () => {
    const user = userEvent.setup();
    const initial = createInitialState('2026-12-21');
    initial.weightLogs = [{ date: '2026-12-21', weightKg: 56.5 }];
    initial.profile.currentWeightKg = 56.5;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));

    renderProgressTab();

    const fileInput = screen.getByLabelText(/Nhập dữ liệu sao lưu JSON/i);

    // 1. Invalid JSON file
    const badFile = new File(['{not valid json'], 'bad.json', {
      type: 'application/json',
    });
    await user.upload(fileInput, badFile);

    expect(
      await screen.findByText(/Không thể đọc JSON sao lưu/i),
    ).toBeInTheDocument();
    expect(readStoredState().profile.currentWeightKg).toBe(56.5);

    // 2. Valid backup file -> must ask confirmation before applying
    const incoming = createInitialState('2026-12-21');
    incoming.profile.targetWeightKg = 66;
    incoming.profile.currentWeightKg = 61;
    incoming.weightLogs = [{ date: '2026-12-21', weightKg: 61 }];
    const validFile = new File([exportBackupJson(incoming)], 'backup.json', {
      type: 'application/json',
    });
    await user.upload(
      screen.getByLabelText(/Nhập dữ liệu sao lưu JSON/i),
      validFile,
    );

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/Xác nhận khôi phục dữ liệu/i),
    ).toBeInTheDocument();
    // Not yet applied before confirmation
    expect(readStoredState().profile.targetWeightKg).toBe(63);

    await user.click(
      within(dialog).getByRole('button', { name: /Xác nhận khôi phục/i }),
    );
    expect(readStoredState().profile.targetWeightKg).toBe(66);
    expect(readStoredState().profile.currentWeightKg).toBe(61);
  });

  it('toggles Dark/Light theme class on document.documentElement and supports 2-step reset', async () => {
    const user = userEvent.setup();
    renderProgressTab();

    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await user.click(screen.getByRole('button', { name: /Sáng \(Light\)/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(readStoredState().uiPreferences.theme).toBe('light');

    await user.click(screen.getByRole('button', { name: /Tối \(Dark\)/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(readStoredState().uiPreferences.theme).toBe('dark');

    // 2-step reset
    await user.click(
      screen.getByRole('button', { name: /Khôi phục dữ liệu mặc định/i }),
    );
    expect(
      screen.getByRole('button', { name: /Xác nhận đặt lại mặc định/i }),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: /Xác nhận đặt lại mặc định/i }),
    );
    expect(readStoredState().weightLogs).toEqual([]);
  });

  it('computes main compound PRs strictly from done === true sets and renders 3-step guide', () => {
    const seeded = createInitialState('2026-12-21');
    seeded.workoutHistory = [
      {
        id: 'w1',
        date: '2026-12-19',
        templateId: 'fb_a',
        title: 'Full Body A',
        durationMinutes: 50,
        totalVolumeKg: 1200,
        completedAt: '2026-12-19T18:00:00.000Z',
        exercises: [
          {
            exerciseId: 'barbell_bench_press',
            exerciseName: 'Đẩy ngực ngang tạ đòn',
            sets: [
              { setNumber: 1, weightKg: 50, reps: 8, done: true },
              // Unchecked 100kg set MUST NOT count as PR
              { setNumber: 2, weightKg: 100, reps: 5, done: false },
            ],
          },
        ],
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));

    renderProgressTab();

    expect(screen.getByTestId('quick-guide-section')).toBeInTheDocument();
    const prSection = screen.getByTestId('compound-pr-section');
    expect(within(prSection).getByText('50 kg × 8 rep')).toBeInTheDocument();
    expect(within(prSection).queryByText(/100 kg/)).not.toBeInTheDocument();
    // Workout history list shows completed workout with 1/2 sets done
    expect(screen.getByText('Full Body A')).toBeInTheDocument();
    expect(screen.getByText(/1\/2 set hoàn thành/i)).toBeInTheDocument();

    // 3-step quick guide
    const guide = screen.getByTestId('quick-guide-section');
    expect(within(guide).getByText(/Safari/i)).toBeInTheDocument();
    expect(within(guide).getByText(/Thêm vào MH chính/i)).toBeInTheDocument();
    expect(within(guide).getByText(/Tập Gym/i)).toBeInTheDocument();
    const gcalLink = within(guide).getByRole('link', {
      name: /Google Calendar/i,
    });
    expect(gcalLink).toHaveAttribute('href', GOOGLE_CALENDAR_IMPORT_URL);
    expect(
      within(guide).getByText(/Xuất dữ liệu sao lưu \(\.json\)/i),
    ).toBeInTheDocument();
  });

  it('updates profile fields and manual macro override', async () => {
    const user = userEvent.setup();
    renderProgressTab();

    const waterInput = screen.getByLabelText(/Mục tiêu nước uống/i);
    await user.clear(waterInput);
    await user.type(waterInput, '3000');
    await user.click(screen.getByRole('button', { name: /Lưu hồ sơ/i }));
    expect(readStoredState().profile.waterTargetMl).toBe(3000);

    // Enable manual macro override
    const overrideSwitch = screen.getByRole('switch', {
      name: /Tự chỉnh Macro thủ công/i,
    });
    await user.click(overrideSwitch);
    expect(readStoredState().profile.manualMacroOverride.enabled).toBe(true);

    const calInput = screen.getByLabelText(/Calo mục tiêu \(kcal\)/i);
    fireEvent.change(calInput, { target: { value: '2700' } });
    await user.click(screen.getByRole('button', { name: /Lưu Macro thủ công/i }));
    expect(readStoredState().profile.manualMacroOverride.calories).toBe(2700);
    expect(screen.getByTestId('progress-target-calories')).toHaveTextContent(
      '2700 kcal',
    );
  });

  it('disables active phase button so clicking it cannot overwrite customized weekly schedule', async () => {
    const user = userEvent.setup();
    const seeded = createInitialState('2026-12-21');
    // User is in Phase 1 (defaultSessions=3), but customized to 5 sessions/week with custom weekday
    seeded.schedule.sessionsPerWeek = 5;
    seeded.schedule.weeklySlots = [
      {
        id: 'custom_1',
        weekday: 2,
        templateId: 'ul5_upper',
        startTime: '18:30',
        endTime: '19:30',
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));

    renderProgressTab();

    const activePhaseBtn = screen.getByRole('button', {
      name: /Đang ở giai đoạn 1/i,
    });
    expect(activePhaseBtn).toBeDisabled();

    await user.click(activePhaseBtn);
    const stored = readStoredState();
    expect(stored.schedule.sessionsPerWeek).toBe(5);
    expect(stored.schedule.weeklySlots).toEqual(seeded.schedule.weeklySlots);
  });

  it('preserves unsaved profile and manual macro draft edits when toggling goalMode or manualMacroOverride', async () => {
    const user = userEvent.setup();
    renderProgressTab();

    const heightInput = screen.getByLabelText(/Chiều cao \(cm\)/i);
    await user.clear(heightInput);
    await user.type(heightInput, '172');

    // Toggle manualMacroOverride on -> must NOT clobber unsaved heightCm draft
    await user.click(
      screen.getByRole('switch', { name: /Tự chỉnh Macro thủ công/i }),
    );
    expect(heightInput).toHaveValue(172);

    // Edit manual macro calories draft, then switch goalMode -> neither draft should be wiped
    const calInput = screen.getByLabelText(/Calo mục tiêu \(kcal\)/i);
    await user.clear(calInput);
    await user.type(calInput, '2650');

    await user.click(screen.getByRole('button', { name: /Mini-Cut/i }));
    expect(heightInput).toHaveValue(172);
    expect(calInput).toHaveValue(2650);
  });

  it('shows error-styled notice and preserves targetWeightKg when blank or invalid', async () => {
    const user = userEvent.setup();
    renderProgressTab();

    const targetWeightInput = screen.getByLabelText(/Cân nặng mục tiêu \(kg\)/i);
    await user.clear(targetWeightInput);
    await user.click(screen.getByRole('button', { name: /Lưu hồ sơ/i }));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/thông số hợp lệ/i);
    expect(alert.className).toContain('text-rose-');
    expect(readStoredState().profile.targetWeightKg).toBe(63);
  });

  it('rejects invalid default workout hours (end <= start) with error notice without modifying schedule', async () => {
    const user = userEvent.setup();
    renderProgressTab();

    const startInput = screen.getByLabelText(/Giờ bắt đầu mặc định \(Tiến độ\)/i);
    const endInput = screen.getByLabelText(/Giờ kết thúc mặc định \(Tiến độ\)/i);
    fireEvent.change(startInput, { target: { value: '19:00' } });
    fireEvent.change(endInput, { target: { value: '18:00' } });

    await user.click(
      screen.getByRole('button', { name: /Áp dụng khung giờ cho lịch tuần/i }),
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Giờ kết thúc phải sau giờ bắt đầu/i);
    expect(alert.className).toContain('text-rose-');

    const stored = readStoredState();
    expect(stored.schedule.defaultStartTime).toBe('17:00');
    expect(stored.schedule.defaultEndTime).toBe('18:00');
    expect(stored.schedule.weeklySlots[0].startTime).toBe('17:00');
  });

  it('rejects out-of-range/blank manual macros with rose alert, switches label to Đạm (thủ công), and ignores 0-rep/0-kg PR sets', async () => {
    const user = userEvent.setup();
    const seeded = createInitialState('2026-12-21');
    seeded.profile.manualMacroOverride = {
      enabled: true,
      calories: 2500,
      proteinG: 110,
      carbsG: 340,
      fatG: 70,
    };
    seeded.weightLogs = [{ date: '2026-12-21', weightKg: 58 }];
    seeded.profile.currentWeightKg = 58;
    seeded.workoutHistory = [
      {
        id: 'w-pr-zero',
        date: '2026-12-19',
        templateId: 'fb_a',
        title: 'Full Body A',
        durationMinutes: 45,
        totalVolumeKg: 500,
        completedAt: '2026-12-19T18:00:00.000Z',
        exercises: [
          {
            exerciseId: 'barbell_bench_press',
            exerciseName: 'Đẩy ngực ngang tạ đòn',
            sets: [
              { setNumber: 1, weightKg: 50, reps: 8, done: true },
              { setNumber: 2, weightKg: 120, reps: 0, done: true },
              { setNumber: 3, weightKg: 0, reps: 20, done: true },
            ],
          },
        ],
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));

    renderProgressTab();

    expect(screen.getByText('Đạm (thủ công)')).toBeInTheDocument();
    expect(screen.queryByText('Đạm (1.9g/kg)')).not.toBeInTheDocument();

    const prSection = screen.getByTestId('compound-pr-section');
    expect(within(prSection).getByText('50 kg × 8 rep')).toBeInTheDocument();
    expect(within(prSection).queryByText(/120 kg/)).not.toBeInTheDocument();

    // WeightChart dot uses theme-aware stroke classes rather than hardcoded #0f172a
    const dot = screen.getByTestId('weight-chart-dot');
    expect(dot).not.toHaveAttribute('stroke', '#0f172a');
    expect(dot.getAttribute('class')).toContain('stroke-white');
    expect(dot.getAttribute('class')).toContain('dark:stroke-slate-950');

    // Invalid manual macro value -> rose alert, state untouched
    const calInput = screen.getByLabelText(/Calo mục tiêu \(kcal\)/i);
    fireEvent.change(calInput, { target: { value: '500' } });
    await user.click(screen.getByRole('button', { name: /Lưu Macro thủ công/i }));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/macro hợp lệ/i);
    expect(alert.className).toContain('text-rose-');
    expect(readStoredState().profile.manualMacroOverride.calories).toBe(2500);
  });

  it('closes backup dialog on Escape with focus transfer, resyncs weightInput, and clears notices on reset', async () => {
    const user = userEvent.setup();
    const initial = createInitialState('2026-12-21');
    initial.weightLogs = [{ date: '2026-12-21', weightKg: 59 }];
    initial.profile.currentWeightKg = 59;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));

    renderProgressTab();

    // Trigger backup dialog
    const incoming = createInitialState('2026-12-21');
    incoming.profile.targetWeightKg = 68;
    const validFile = new File([exportBackupJson(incoming)], 'backup.json', {
      type: 'application/json',
    });
    const fileInput = screen.getByLabelText(/Nhập dữ liệu sao lưu JSON/i);
    expect(fileInput.closest('label')?.className).toContain('focus-within:ring-2');

    await user.upload(fileInput, validFile);
    const dialog = await screen.findByRole('dialog');
    const cancelBtn = within(dialog).getByRole('button', { name: 'Hủy' });
    expect(cancelBtn).toHaveFocus();

    // Escape closes dialog without modifying state
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(readStoredState().profile.targetWeightKg).toBe(63);

    // Re-open dialog, trigger reset directly -> clears pendingBackup and resyncs weightInput to 55
    await user.upload(
      screen.getByLabelText(/Nhập dữ liệu sao lưu JSON/i),
      validFile,
    );
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    // Trigger reset via closing with Escape first, producing an importError, then resetting
    await user.keyboard('{Escape}');
    const badFile = new File(['{bad'], 'bad.json', { type: 'application/json' });
    await user.upload(
      screen.getByLabelText(/Nhập dữ liệu sao lưu JSON/i),
      badFile,
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /Khôi phục dữ liệu mặc định/i }),
    );
    await user.click(
      screen.getByRole('button', { name: /Xác nhận đặt lại mặc định/i }),
    );

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Cân nặng \(kg\)/i)).toHaveValue(55);
  });

  it('renders WeeklyReviewCard with evidence-based insights and switches weeks cleanly', async () => {
    const user = userEvent.setup();
    const seeded = createInitialState('2026-12-21');
    seeded.workoutHistory = [
      {
        id: 'wk-1',
        date: '2026-12-21',
        templateId: 'fb_a',
        title: 'Full Body A',
        durationMinutes: 50,
        totalVolumeKg: 2400,
        exercises: [],
        completedAt: '2026-12-21T18:00:00.000Z',
      },
    ];
    seeded.nutritionLogsByDate['2026-12-21'] = [
      {
        id: 'nt-1',
        foodId: null,
        name: 'Bữa ăn tuần',
        servingLabel: '1 ngày',
        slot: 'lunch',
        context: 'outside',
        multiplier: 1,
        calories: 1850,
        proteinG: 58,
        carbsG: 260,
        fatG: 55,
        loggedAt: '2026-12-21T12:00:00.000Z',
      },
    ];
    seeded.dailyHabitsByDate['2026-12-21'] = {
      waterMl: 1500,
      sleepHours: 5.5,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));

    renderProgressTab();

    const section = screen.getByTestId('weekly-review-section');
    expect(within(section).getByTestId('weekly-review-range')).toHaveTextContent(
      '21/12 – 27/12',
    );
    expect(within(section).getByTestId('weekly-weaknesses')).toHaveTextContent(
      /58\/105g/i,
    );
    expect(within(section).getByTestId('weekly-advice')).toHaveTextContent(
      /5\.5 giờ/i,
    );

    const nextBtn = within(section).getByRole('button', { name: 'Tuần sau' });
    expect(nextBtn).toBeDisabled();

    await user.click(within(section).getByRole('button', { name: 'Tuần trước' }));
    expect(within(section).getByTestId('weekly-review-range')).toHaveTextContent(
      '14/12 – 20/12',
    );
    expect(nextBtn).not.toBeDisabled();
    expect(
      within(section).getByText(/Chưa có dữ liệu tuần này/i),
    ).toBeInTheDocument();

    await user.click(within(section).getByRole('button', { name: 'Tuần này' }));
    expect(within(section).getByTestId('weekly-review-range')).toHaveTextContent(
      '21/12 – 27/12',
    );
  });

  it('pauses current week from WeeklyReviewCard and restarts roadmap to Week 1 with optional history clear', async () => {
    const user = userEvent.setup();
    const seeded = createInitialState('2026-11-23');
    seeded.schedule.currentPhase = 2;
    seeded.workoutHistory = [
      {
        id: 'old-w',
        date: '2026-12-14',
        templateId: 'fb_a',
        title: 'Full Body A',
        durationMinutes: 50,
        totalVolumeKg: 2400,
        exercises: [],
        completedAt: '2026-12-14T18:00:00.000Z',
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));

    renderProgressTab();

    // Pause current week from WeeklyReviewCard
    const weeklySection = screen.getByTestId('weekly-review-section');
    await user.click(
      within(weeklySection).getByRole('button', { name: 'Tạm hoãn tuần này' }),
    );
    expect(
      within(weeklySection).getByTestId('weekly-paused-banner'),
    ).toBeInTheDocument();
    expect(readStoredState().schedule.pausedWeekMondays).toEqual(['2026-12-21']);

    // Restart from Week 1 keeping history
    const controls = screen.getByTestId('roadmap-controls');
    await user.click(
      within(controls).getByRole('button', { name: /Bắt đầu lại từ Tuần 1/i }),
    );
    await user.click(
      within(controls).getByRole('button', {
        name: /Xác nhận về Tuần 1 hôm nay/i,
      }),
    );

    let stored = readStoredState();
    expect(stored.profile.startDate).toBe('2026-12-21');
    expect(stored.schedule.currentPhase).toBe(1);
    expect(stored.schedule.pausedWeekMondays).toEqual([]);
    expect(stored.workoutHistory).toHaveLength(1);
    expect(screen.getByText(/Tuần 1\/52/i)).toBeInTheDocument();

    // Restart again clearing history
    await user.click(
      within(controls).getByRole('button', { name: /Bắt đầu lại từ Tuần 1/i }),
    );
    await user.click(
      within(controls).getByLabelText(/Xóa luôn lịch sử tập/i),
    );
    await user.click(
      within(controls).getByRole('button', {
        name: /Xác nhận về Tuần 1 hôm nay/i,
      }),
    );

    stored = readStoredState();
    expect(stored.workoutHistory).toEqual([]);
  });
});

describe('App full integration', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 21, 9, 0, 0));
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows dismissible recovery banner when corrupted localStorage is detected', async () => {
    const user = userEvent.setup();
    localStorage.setItem(STORAGE_KEY, '{corrupt_json');

    render(<App />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/khôi phục về mặc định/i);

    await user.click(within(alert).getByRole('button', { name: /Đóng/i }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('wires all 4 tabs and hides mobile bottom nav during active WorkoutRunner', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Mobile nav visible initially
    expect(
      screen.getByRole('navigation', { name: 'Điều hướng di động' }),
    ).toBeInTheDocument();

    // Start workout from TodayTab -> navigates to ScheduleTab with WorkoutRunner and hides mobile nav
    await user.click(screen.getByRole('button', { name: /Bắt đầu tập/i }));
    expect(
      screen.getByRole('button', { name: /Hoàn thành buổi tập/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: 'Điều hướng di động' }),
    ).not.toBeInTheDocument();

    // Exit workout -> restores mobile nav
    await user.click(screen.getByRole('button', { name: /Thoát buổi tập/i }));
    expect(
      screen.getByRole('navigation', { name: 'Điều hướng di động' }),
    ).toBeInTheDocument();

    // Navigate to Tiến độ tab via mobile nav
    const mobileNav = screen.getByRole('navigation', {
      name: 'Điều hướng di động',
    });
    await user.click(within(mobileNav).getByRole('button', { name: 'Tiến độ' }));
    expect(
      screen.getByRole('heading', { name: 'Tiến độ' }),
    ).toBeInTheDocument();
  });

  it('keeps active WorkoutRunner mounted across desktop tab switches so checked sets are preserved', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Start workout
    await user.click(screen.getByRole('button', { name: /Bắt đầu tập/i }));
    const firstCard = screen.getAllByTestId('workout-exercise-card')[0];
    const firstTick = within(firstCard).getAllByRole('button', {
      name: /Hoàn thành set/i,
    })[0];
    await user.click(firstTick);
    expect(firstTick).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('rest-timer-bar')).toBeInTheDocument();

    // Switch to Ăn uống via desktop nav mid-workout
    const desktopNav = screen.getByRole('navigation', {
      name: 'Điều hướng chính',
    });
    await user.click(within(desktopNav).getByRole('button', { name: 'Ăn uống' }));
    expect(
      screen.getByLabelText('Tổng dinh dưỡng trong ngày'),
    ).toBeInTheDocument();

    // Switch back to Lịch & Tập -> ticked set and rest timer must still be present
    await user.click(
      within(desktopNav).getByRole('button', { name: 'Lịch & Tập' }),
    );
    const restoredCard = screen.getAllByTestId('workout-exercise-card')[0];
    const restoredTick = within(restoredCard).getAllByRole('button', {
      name: /Hoàn thành set/i,
    })[0];
    expect(restoredTick).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('rest-timer-bar')).toBeInTheDocument();
  });

  it('renders Vietnamese recovery UI from AppErrorBoundary when a child throws', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    function Bomb(): never {
      throw new Error('Boom render failure');
    }

    render(
      <AppErrorBoundary>
        <Bomb />
      </AppErrorBoundary>,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Đã xảy ra lỗi ngoài ý muốn/i);
    expect(alert).toHaveTextContent(/Boom render failure/i);
    expect(screen.getByRole('button', { name: /Tải lại trang/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đặt lại dữ liệu/i })).toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });

  it('toggles Light/Dark theme from the global Layout header/sidebar with 1 tap without leaving Hôm nay', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const toggleButtons = screen.getAllByRole('button', {
      name: /Chuyển sang giao diện Sáng/i,
    });
    expect(toggleButtons.length).toBeGreaterThanOrEqual(1);

    await user.click(toggleButtons[0]);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(readStoredState().uiPreferences.theme).toBe('light');

    const backToDarkButtons = screen.getAllByRole('button', {
      name: /Chuyển sang giao diện Tối/i,
    });
    await user.click(backToDarkButtons[0]);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(readStoredState().uiPreferences.theme).toBe('dark');
  });

  it('navigates from TodayTab Xem đánh giá tuần button straight to weekly review on ProgressTab', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: /Xem đánh giá tuần/i }),
    );
    expect(screen.getByTestId('weekly-review-section')).toBeInTheDocument();
  });
});
