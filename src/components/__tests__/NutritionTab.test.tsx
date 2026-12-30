import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppStateProvider } from '../../context/AppStateContext';
import { FOODS } from '../../data/foods';
import { createInitialState } from '../../lib/storage';
import { STORAGE_KEY } from '../../types/domain';
import { NutritionTab } from '../NutritionTab';

function renderNutritionTab() {
  return render(
    <AppStateProvider>
      <NutritionTab />
    </AppStateProvider>,
  );
}

describe('NutritionTab & HomeMealBuilder', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    // Monday 2026-12-21 11:30 local time
    vi.setSystemTime(new Date(2026, 11, 21, 11, 30, 0));
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('logs a family home meal via HomeMealBuilder and updates sticky daily totals immediately', async () => {
    const user = userEvent.setup();
    renderNutritionTab();

    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(/^0\s*\//);
    expect(screen.getByTestId('sticky-protein')).toHaveTextContent(/^0\s*\//);
    expect(screen.getByText('Chưa đủ chất')).toBeInTheDocument();

    const lunchCard = screen.getByTestId('meal-card-lunch');

    // Select 2 bowls of rice
    await user.click(within(lunchCard).getByRole('button', { name: '2 chén' }));

    // Pick savory dish Thịt kho trứng and set portion to Nhiều (1.4x)
    await user.click(
      within(lunchCard).getByRole('button', { name: /Thịt kho trứng/i }),
    );
    await user.click(
      within(lunchCard).getByRole('button', { name: /Nhiều \(1\.4x\)/i }),
    );

    // Pick soup/veggie Canh chua cá
    await user.click(
      within(lunchCard).getByRole('button', { name: /Canh chua cá/i }),
    );

    // Submit home meal
    await user.click(
      within(lunchCard).getByRole('button', { name: /Ghi bữa cơm nhà/i }),
    );

    // 2*195 + 270*1.4 + 120 = 390 + 378 + 120 = 888 kcal
    // 2*4 + 19*1.4 + 12 = 8 + 26.6 + 12 = 46.6 -> 47g protein
    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(/^888\s*\//);
    expect(screen.getByTestId('sticky-protein')).toHaveTextContent(/^47\s*\//);

    const logSection = screen.getByTestId('grouped-meal-log');
    expect(logSection).toHaveTextContent(/2 chén cơm trắng/i);
    expect(logSection).toHaveTextContent(/Thịt kho trứng \(lớn\)/i);
    expect(logSection).toHaveTextContent(/Canh chua cá/i);
  });

  it('switches a meal slot to outside suggestions and logs a ranked template at 1.5x multiplier', async () => {
    const user = userEvent.setup();
    renderNutritionTab();

    const lunchCard = screen.getByTestId('meal-card-lunch');

    // Switch lunch card from Cơm nhà to Ăn ngoài (Gợi ý)
    await user.click(
      within(lunchCard).getByRole('button', { name: /Ăn ngoài \(Gợi ý\)/i }),
    );

    // Highest-protein lunch template should appear
    expect(
      within(lunchCard).getByText(/Cơm gà xé thêm thịt \+ Sữa chua/i),
    ).toBeInTheDocument();

    // Select 1.5x portion multiplier
    await user.click(within(lunchCard).getByRole('button', { name: '1.5x' }));

    // Tap "Đã ăn bữa này" on the first ranked template
    const logButtons = within(lunchCard).getAllByRole('button', {
      name: /Đã ăn bữa này/i,
    });
    await user.click(logButtons[0]);

    // First ranked lunch template: out_com_ga_xe_them_thit (610 kcal, 42P) + conv_sua_chua_hy_lap (95 kcal, 9P)
    // At 1.5x: (610 + 95) * 1.5 = 1057.5 -> 1058 kcal; (42 + 9) * 1.5 = 76.5 -> 77g protein
    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(/^1058\s*\//);
    expect(screen.getByTestId('sticky-protein')).toHaveTextContent(/^77\s*\//);

    const logSection = screen.getByTestId('grouped-meal-log');
    expect(logSection).toHaveTextContent(/Cơm gà xé thêm thịt/i);
    expect(logSection).toHaveTextContent(/1\.5x/);
  });

  it('filters the muscle-building food library by role and context and adds matching food to today', async () => {
    const user = userEvent.setup();
    renderNutritionTab();

    const library = screen.getByTestId('food-library-section');

    await user.click(
      within(library).getByRole('button', { name: 'Đạm xây cơ' }),
    );
    await user.click(
      within(library).getByRole('button', { name: 'Món ăn ngoài dễ gọi' }),
    );

    // Matching protein + outside item should be present
    expect(
      within(library).getByText('Cơm gà xé thêm thịt (ít mỡ)'),
    ).toBeInTheDocument();
    expect(
      within(library).getByText('Cơm gạo lứt / trắng + ức gà áp chảo'),
    ).toBeInTheDocument();

    // Non-matching items must be excluded
    expect(within(library).queryByText('Cơm trắng')).not.toBeInTheDocument();
    expect(
      within(library).queryByText('Ức gà luộc/hấp sẵn'),
    ).not.toBeInTheDocument();
    expect(
      within(library).queryByText('Cơm tấm sườn nướng + trứng ốp la'),
    ).not.toBeInTheDocument();

    // Add Cơm gà xé thêm thịt (ít mỡ) (610 kcal, 42P)
    const addButtons = within(library).getAllByRole('button', {
      name: /\+ Thêm vào hôm nay/i,
    });
    const expectedMatches = FOODS.filter(
      (f) => f.role === 'protein' && f.context === 'outside',
    );
    expect(addButtons).toHaveLength(expectedMatches.length);

    await user.click(addButtons[0]);

    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(/^610\s*\//);
    expect(screen.getByTestId('sticky-protein')).toHaveTextContent(/^42\s*\//);
  });

  it('saves custom food to library and persists when "Lưu vào Món của riêng tôi" is checked', async () => {
    const user = userEvent.setup();
    renderNutritionTab();

    const form = screen.getByTestId('custom-food-form');

    await user.type(
      within(form).getByLabelText(/Tên món/i),
      'Sinh tố yến mạch whey',
    );
    await user.clear(within(form).getByLabelText(/Khẩu phần/i));
    await user.type(
      within(form).getByLabelText(/Khẩu phần/i),
      '1 bình 450ml',
    );
    await user.clear(within(form).getByLabelText(/Calo/i));
    await user.type(within(form).getByLabelText(/Calo/i), '450');
    await user.clear(within(form).getByLabelText(/Đạm/i));
    await user.type(within(form).getByLabelText(/Đạm/i), '30');
    await user.clear(within(form).getByLabelText(/Tinh bột/i));
    await user.type(within(form).getByLabelText(/Tinh bột/i), '55');
    await user.clear(within(form).getByLabelText(/Chất béo/i));
    await user.type(within(form).getByLabelText(/Chất béo/i), '12');

    const saveCheckbox = within(form).getByLabelText(
      /Lưu vào Món của riêng tôi/i,
    );
    expect(saveCheckbox).toBeChecked();

    await user.click(
      within(form).getByRole('button', { name: /Thêm món tùy chỉnh/i }),
    );

    // Sticky totals and daily log updated
    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(/^450\s*\//);
    expect(screen.getByTestId('sticky-protein')).toHaveTextContent(/^30\s*\//);
    expect(screen.getByTestId('grouped-meal-log')).toHaveTextContent(
      'Sinh tố yến mạch whey',
    );

    // Food library displays the newly saved custom food
    const library = screen.getByTestId('food-library-section');
    expect(
      within(library).getByText('Sinh tố yến mạch whey'),
    ).toBeInTheDocument();

    // Persisted to localStorage customFoods
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(
      stored.customFoods.some(
        (f: { name: string }) => f.name === 'Sinh tố yến mạch whey',
      ),
    ).toBe(true);
  });

  it('navigates dates with day switcher and adjusts multiplier or deletes entries with live recalculation', async () => {
    const user = userEvent.setup();
    const state = createInitialState('2026-12-21');
    state.nutritionLogsByDate['2026-12-21'] = [
      {
        id: 'seed-entry-1',
        foodId: 'conv_whey_protein',
        name: 'Whey Protein pha nước',
        servingLabel: '1 muỗng (~30g)',
        slot: 'snack',
        context: 'convenient',
        multiplier: 1,
        calories: 120,
        proteinG: 24,
        carbsG: 3,
        fatG: 1.5,
        loggedAt: '2026-12-21T08:00:00.000Z',
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    renderNutritionTab();

    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(/^120\s*\//);

    // Navigate to next day (2026-12-22)
    await user.click(screen.getByRole('button', { name: 'Ngày sau' }));
    expect(screen.getByTestId('selected-date-label')).toHaveTextContent(
      /22\/12\/2026/,
    );
    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(/^0\s*\//);

    // Navigate back to 2026-12-21
    await user.click(screen.getByRole('button', { name: 'Ngày trước' }));
    expect(screen.getByTestId('selected-date-label')).toHaveTextContent(
      /21\/12\/2026/,
    );
    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(/^120\s*\//);

    // Increase multiplier by +0.5 -> 1.5x -> 180 kcal, 36g protein
    await user.click(
      screen.getByRole('button', {
        name: /Tăng khẩu phần Whey Protein pha nước/i,
      }),
    );
    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(/^180\s*\//);
    expect(screen.getByTestId('sticky-protein')).toHaveTextContent(/^36\s*\//);

    // Decrease multiplier twice -> clamps at 0.5x -> 60 kcal
    const decBtn = screen.getByRole('button', {
      name: /Giảm khẩu phần Whey Protein pha nước/i,
    });
    await user.click(decBtn);
    await user.click(decBtn);
    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(/^60\s*\//);
    expect(decBtn).toBeDisabled();

    // Delete entry -> returns to 0
    await user.click(
      screen.getByRole('button', { name: /Xóa Whey Protein pha nước/i }),
    );
    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(/^0\s*\//);
    expect(screen.getByTestId('grouped-meal-log')).not.toHaveTextContent(
      'Whey Protein pha nước',
    );
  });

  it('hides 0 kcal deficit clause when calories are met but protein is low', () => {
    const state = createInitialState('2026-12-21');
    state.nutritionLogsByDate['2026-12-21'] = [
      {
        id: 'seed-high-cal-low-pro',
        foodId: null,
        name: 'Bữa nhiều tinh bột',
        servingLabel: '1 phần',
        slot: 'lunch',
        context: 'outside',
        multiplier: 1,
        calories: 2600,
        proteinG: 30,
        carbsG: 450,
        fatG: 70,
        loggedAt: '2026-12-21T12:00:00.000Z',
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    renderNutritionTab();

    expect(screen.getByText('Đủ calo nhưng thiếu đạm')).toBeInTheDocument();
    const verdictBar = screen.getByTestId('nutrition-verdict-summary');
    expect(verdictBar.textContent).not.toMatch(/\b0\s*kcal\b/i);
    expect(verdictBar.textContent).toMatch(/đạm/i);
  });

  it('updates meal slot modes and library context when switching day style filter', async () => {
    const user = userEvent.setup();
    renderNutritionTab();

    // Initially home_and_out -> lunch & dinner default to Cơm nhà (HomeMealBuilder)
    expect(
      within(screen.getByTestId('meal-card-lunch')).getByRole('button', {
        name: /Ghi bữa cơm nhà/i,
      }),
    ).toBeInTheDocument();

    // Switch to Ăn ngoài cả ngày
    await user.click(
      screen.getByRole('button', { name: 'Ăn ngoài cả ngày' }),
    );
    expect(
      within(screen.getByTestId('meal-card-lunch')).queryByRole('button', {
        name: /Ghi bữa cơm nhà/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId('meal-card-dinner')).getAllByRole('button', {
        name: /Đã ăn bữa này/i,
      }).length,
    ).toBeGreaterThan(0);

    // Switch to Đồ tiện lợi / Bù nhanh -> library filters to convenient items
    await user.click(
      screen.getByRole('button', { name: 'Đồ tiện lợi / Bù nhanh' }),
    );
    const library = screen.getByTestId('food-library-section');
    expect(
      within(library).getByText('Ức gà luộc/hấp sẵn'),
    ).toBeInTheDocument();
    expect(within(library).queryByText('Cơm trắng')).not.toBeInTheDocument();
  });

  it('uses single-plus date-aware add button, opaque sticky backdrop without duplicate safe-top padding, and validates custom macros', async () => {
    const user = userEvent.setup();
    renderNutritionTab();

    const summarySection = screen.getByLabelText('Tổng dinh dưỡng trong ngày');
    expect(summarySection.className).not.toContain('env(safe-area-inset-top');
    expect(summarySection.className).toContain('bg-slate-50/95');

    const library = screen.getByTestId('food-library-section');
    const todayAddBtn = within(library).getAllByRole('button', {
      name: '+ Thêm vào hôm nay',
    })[0];
    // No duplicate <Plus /> icon inside button that already starts with "+"
    expect(todayAddBtn.querySelector('svg')).toBeNull();

    // Navigate to another day -> button updates to "+ Thêm vào ngày này"
    await user.click(screen.getByRole('button', { name: 'Ngày sau' }));
    expect(
      within(library).getAllByRole('button', { name: '+ Thêm vào ngày này' })
        .length,
    ).toBeGreaterThan(0);

    // Custom food negative macro rejected with role="alert" (bypassing native min=0 popup)
    const form = screen.getByTestId('custom-food-form');
    await user.type(within(form).getByLabelText(/Tên món/i), 'Món thử nghiệm');
    fireEvent.change(within(form).getByLabelText(/Calo/i), {
      target: { value: '-100' },
    });
    fireEvent.submit(form);
    expect(within(form).getByRole('alert')).toHaveTextContent(/hợp lệ/i);
  });

  it('places selected foods tray above food library, supports diacritic-insensitive search, and provides inline food card stepper', async () => {
    const user = userEvent.setup();
    renderNutritionTab();

    const mealLog = screen.getByTestId('grouped-meal-log');
    const library = screen.getByTestId('food-library-section');

    // grouped-meal-log must appear BEFORE food-library-section in DOM order
    expect(
      mealLog.compareDocumentPosition(library) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Diacritic-insensitive search: "uc ga" finds Ức gà luộc/hấp sẵn
    const searchInput = within(library).getByRole('searchbox', {
      name: /Tìm kiếm món ăn/i,
    });
    await user.type(searchInput, 'uc ga');
    expect(
      within(library).getByText('Ức gà luộc/hấp sẵn'),
    ).toBeInTheDocument();
    expect(
      within(library).queryByText('Phở bò tái nạm'),
    ).not.toBeInTheDocument();

    // Clear search and verify "pho bo" matches
    await user.click(
      within(library).getByRole('button', { name: /Xóa từ khóa tìm kiếm/i }),
    );
    await user.type(searchInput, 'pho bo');
    expect(
      within(library).getByText('Phở bò tái nạm (thêm thịt)'),
    ).toBeInTheDocument();

    // Clear and search back "uc ga", add it, and test inline stepper
    await user.click(
      within(library).getByRole('button', { name: /Xóa từ khóa tìm kiếm/i }),
    );
    await user.type(searchInput, 'uc ga luoc');
    const addBtn = within(library).getByRole('button', {
      name: '+ Thêm vào hôm nay',
    });
    await user.click(addBtn);

    // Sticky quick selected bar & top grouped-meal-log update immediately
    expect(screen.getByTestId('sticky-selected-bar')).toHaveTextContent(
      /Đã chọn 1 món/i,
    );
    expect(mealLog).toHaveTextContent('Ức gà luộc/hấp sẵn');

    // Inline controls replace the add button on the chosen food card
    expect(within(library).getByText(/Đã chọn • 1x/i)).toBeInTheDocument();
    const incBtn = within(library).getByRole('button', {
      name: 'Thêm 0.5 phần Ức gà luộc/hấp sẵn',
    });
    const decBtn = within(library).getByRole('button', {
      name: 'Bớt 0.5 phần Ức gà luộc/hấp sẵn',
    });
    expect(
      within(library).getByRole('button', {
        name: 'Bỏ chọn Ức gà luộc/hấp sẵn',
      }),
    ).toBeInTheDocument();

    const ucGa = FOODS.find((f) => f.name === 'Ức gà luộc/hấp sẵn')!;
    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(
      new RegExp(`^${ucGa.calories}\\s*/`),
    );

    // +0.5 -> 1.5x
    await user.click(incBtn);
    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(
      new RegExp(`^${Math.round(ucGa.calories * 1.5)}\\s*/`),
    );
    expect(within(library).getByText(/Đã chọn • 1\.5x/i)).toBeInTheDocument();

    // Decrement 3 times: 1.5x -> 1x -> 0.5x -> removed
    await user.click(decBtn);
    await user.click(decBtn);
    await user.click(decBtn);

    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(/^0\s*\//);
    expect(
      screen.queryByTestId('sticky-selected-bar'),
    ).not.toBeInTheDocument();
    expect(
      within(library).getByRole('button', { name: '+ Thêm vào hôm nay' }),
    ).toBeInTheDocument();
  });

  it('shows smart snack/smoothie boosters when under target, logs them in 1 tap, and hides shelf once on target', async () => {
    const user = userEvent.setup();
    renderNutritionTab();

    const shelf = screen.getByTestId('nutrition-smart-boosters');
    expect(within(shelf).getByText(/Gợi ý bù phần thiếu/i)).toBeInTheDocument();
    expect(within(shelf).getByText(/Sinh tố chuối Whey/i)).toBeInTheDocument();

    // Toggle to include main outside meals too
    await user.click(
      within(shelf).getByRole('button', { name: 'Cả món chính' }),
    );
    await user.click(
      within(shelf).getByRole('button', { name: 'Món phụ & Sinh tố' }),
    );

    // 1-tap log Sinh tố chuối Whey (330 kcal, 29g protein)
    await user.click(
      within(shelf).getByRole('button', {
        name: 'Bù nhanh Sinh tố chuối Whey',
      }),
    );

    expect(screen.getByTestId('sticky-calories')).toHaveTextContent(/^330\s*\//);
    expect(screen.getByTestId('sticky-protein')).toHaveTextContent(/^29\s*\//);
    expect(screen.getByTestId('grouped-meal-log')).toHaveTextContent(
      'Sinh tố chuối Whey',
    );

    // Seed on-target day -> booster shelf disappears
    cleanup();
    const onTargetState = createInitialState('2026-12-21');
    onTargetState.nutritionLogsByDate['2026-12-21'] = [
      {
        id: 'full-day',
        foodId: null,
        name: 'Đủ ngày',
        servingLabel: '1 ngày',
        slot: 'lunch',
        context: 'outside',
        multiplier: 1,
        calories: 2480,
        proteinG: 105,
        carbsG: 360,
        fatG: 69,
        loggedAt: '2026-12-21T12:00:00.000Z',
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(onTargetState));
    renderNutritionTab();
    expect(
      screen.queryByTestId('nutrition-smart-boosters'),
    ).not.toBeInTheDocument();
  });
});
