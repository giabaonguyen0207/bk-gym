# Gym Companion (BK Gym Coach) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a 100% client-side offline Vietnamese gym & nutrition PWA for a 19-year-old Bách Khoa student returning to training on a 1-year roadmap, supporting Windows desktop & iPhone Safari, family home-meal quick logging, dynamic outside-meal gap recommendations, live workout rest timing, and Google Calendar reminders.

**Architecture:** Single-page React + TypeScript + Vite PWA persisted under one versioned `localStorage` key (`bk_gym_companion_v1`). Four pure, unit-tested domain modules (`nutritionCalculator`, `scheduleEngine`, `calendarExporter`, `storage`) live under `src/lib/` and are consumed via `AppStateContext` by four responsive Vietnamese tabs (`Hôm nay`, `Lịch & Tập`, `Ăn uống`, `Tiến độ`).

**Tech Stack:** React 19, TypeScript, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `vite-plugin-pwa`, Vitest, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`.

**Spec:** `C:\Users\Windows\.gemini\antigravity\scratch\gym-companion\docs\superpowers\specs\2026-12-26-gym-companion-design.md`

## Global Constraints

- Client-side static web app, zero backend/OAuth/paid APIs, offline-capable via Service Worker (`vite-plugin-pwa`), `base: './'` for `localhost`, Vercel root, and GitHub Pages subpaths.
- 100% Vietnamese UI; exercise names shown bilingually as `Tên tiếng Việt (English Name)` (e.g. `Đẩy ngực ngang (Bench Press)`).
- Responsive layout: Windows desktop (`>= 768px` fixed left sidebar, `max-w-5xl` main content) and iPhone Safari / Standalone PWA (`< 768px` fixed bottom nav, tap targets `>= 44px`, `viewport-fit=cover`, `env(safe-area-inset-bottom)` / `env(safe-area-inset-top)`).
- Dark slate default theme with emerald success / amber warning accents, plus a Dark/Light toggle in Settings.
- Web Audio API rest-timer chime initialized/unlocked only after the first user interaction (iOS Safari requirement), with optional `navigator.vibrate`.
- Browser `Notification` API feature-detected; gracefully hidden/replaced with Google Calendar guidance when unsupported (iOS Safari or denied permission).
- Google Calendar integration uses both `https://calendar.google.com/calendar/render?action=TEMPLATE` (`ctz=Asia/Ho_Chi_Minh`) and RFC 5545 `.ics` export (`VTIMEZONE` `Asia/Ho_Chi_Minh` UTC+7 fixed, `\r\n` CRLF, `VALARM` `-PT30M` and `-PT10M`, `INTERVAL=2` paired Week A/B events for alternating 3-day Full Body, `INTERVAL=1` otherwise), paired with a direct link to `https://calendar.google.com/calendar/u/0/r/settings/export`.
- Single versioned `localStorage` key `bk_gym_companion_v1` with `schemaVersion: 1`.
- Project root: `C:\Users\Windows\.gemini\antigravity\scratch\gym-companion` (initialize git inside Task 1 so every task commits cleanly).

## Review Focus

1. **UTC+7 early-morning date drift (`00:00–06:59` Vietnam time):** Using `toISOString().slice(0, 10)` shifts morning logs to yesterday UTC and breaks streaks → pinned by `toLocalDateString` test in Task 2 and streak test in Task 3.
2. **Retroactive streak wipeout when toggling `examWeekMode` or changing `sessionsPerWeek`:** Turning off 2-day exam mode or upgrading to Phase 2 (4 days/week) must keep past weeks' snapshotted targets in `weeklyTargetsByWeek`, and a partial first week starting after Wednesday (`weekday > 3`) must not break the streak → pinned in Task 3.
3. **Invalid workout time range (`endTime <= startTime`) or long UTF-8 lines in Google Calendar / `.ics` export:** Exporting must clamp non-positive durations to `startTime + 60m`, escape `, ; \ \n`, and fold lines `> 75` UTF-8 octets with `\r\n ` → pinned in Task 4.
4. **Carb-heavy Vietnamese meal trap (`calories > 112%` AND `protein < 90%`):** Must resolve to `'low_protein_high_cal'` (never hidden as `'over'` and never recommending high-calorie carb dishes), surfacing only highest protein-density (`proteinG / calories`) outside/convenient foods → pinned in Task 2.
5. **Corrupt/incompatible JSON backup import or damaged `localStorage`:** Must recover initial state safely on corrupt `localStorage` without crashing, and reject invalid JSON, wrong `schemaVersion`, or missing required branches with `{ ok: false, error }` without overwriting existing user data → pinned in Task 5.

## File Structure

- **Config & PWA assets:**
  - `package.json` — scripts (`dev`, `build`, `preview`, `test`, `typecheck`) and dependencies.
  - `tsconfig.json` — strict TypeScript compiler config.
  - `vite.config.ts` — Vite + React + Tailwind v4 + `vite-plugin-pwa` with `base: './'`.
  - `vitest.config.ts` — Vitest config using `jsdom` environment & setup file.
  - `src/test/setup.ts` — `@testing-library/jest-dom/vitest` setup.
  - `index.html` — Vietnamese `<html lang="vi">`, `viewport-fit=cover`, Apple PWA meta tags, icon links.
  - `src/index.css` — Tailwind v4 entry, safe-area helpers, light/dark custom theme tokens.
  - `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/apple-touch-icon.png` — valid PNG app icons.
- **Types & Seed Data:**
  - `src/types/domain.ts` — all shared domain interfaces, union types, `SCHEMA_VERSION`, and `STORAGE_KEY`.
  - `src/data/exercises.ts` — exercise catalog (VI+EN, alternatives, coaching notes), warm-up checklist, phase rules (`1..4`), and workout templates (`2/3/4/5` splits).
  - `src/data/foods.ts` — ~42 Vietnamese foods (`14` home staples, `18` outside/canteen meals, `10` convenient protein/energy boosts) + 4-slot `MEAL_TEMPLATES`.
  - `src/data/__tests__/seedIntegrity.test.ts` — cross-reference & count checks for seed data.
- **Pure Domain Logic & Tests:**
  - `src/lib/dateUtils.ts` — local `YYYY-MM-DD` formatting, ISO week Monday calculation, day/week diffs.
  - `src/lib/nutritionCalculator.ts` + `src/lib/__tests__/nutritionCalculator.test.ts` — BMR/TDEE/macros, totals, 4-state status, catch-up & outside ranking, `composeHomeMeal`.
  - `src/lib/scheduleEngine.ts` + `src/lib/__tests__/scheduleEngine.test.ts` — weekday distribution, split mapping, A/B alternation, `examWeekMode`, phase prompts, deload advisory, streaks.
  - `src/lib/calendarExporter.ts` + `src/lib/__tests__/calendarExporter.test.ts` — RFC 5545 `.ics` export (with `VTIMEZONE`, folding, `VALARM`, `INTERVAL=2` pairing) & Google Calendar TEMPLATE URLs.
  - `src/lib/storage.ts` + `src/lib/__tests__/storage.test.ts` — initial state, safe `localStorage` load/save, JSON backup export/validation, weight-to-profile sync.
- **State, Utilities & UI:**
  - `src/context/AppStateContext.tsx` — React context managing persisted `AppState`, typed actions, and theme class sync.
  - `src/lib/audioChime.ts` — iOS-safe lazy Web Audio API rest-timer chime + optional vibrate.
  - `src/hooks/useBrowserReminders.ts` — feature-detected PC browser `Notification` scheduler (30m & 10m before workout).
  - `src/components/Layout.tsx` — responsive shell (desktop left sidebar, mobile safe-area bottom nav, 4 tabs).
  - `src/components/TodayTab.tsx` + `src/components/__tests__/TodayTab.test.tsx` — daily overview, workout CTA, 4-state nutrition card, catch-up buttons, water/sleep trackers, phase prompt banner.
  - `src/components/ScheduleTab.tsx` — weekly split selector (`2–5`), exam-week toggle, weekday/time editors, Google Calendar `.ics` + Import link + per-session `+ Google Lịch` buttons, PC reminder toggle.
  - `src/components/WorkoutRunner.tsx` — warm-up checklist, bilingual exercise cards, previous weights, exercise swap modal/menu, set logging, sticky rest countdown timer, workout completion.
  - `src/components/__tests__/ScheduleAndWorkout.test.tsx` — tests for `ScheduleTab` and `WorkoutRunner`.
  - `src/components/HomeMealBuilder.tsx` — 3-tap family home meal composer (rice bowls + 1–2 dishes at `Ít/Vừa/Nhiều` + optional soup/veggie).
  - `src/components/NutritionTab.tsx` + `src/components/__tests__/NutritionTab.test.tsx` — sticky totals, day switcher, day-style filter, 4-slot meals (`Ăn ngoài` ranked / `Cơm nhà` builder), muscle food library, custom food form, meal log editor.
  - `src/components/WeightChart.tsx` — lightweight SVG line chart (actual vs linear 52-week goal).
  - `src/components/ProgressTab.tsx` + `src/components/__tests__/ProgressTab.test.tsx` — 4-phase roadmap, deload banner, weigh-in log & chart, workout history/PRs, profile & theme settings, JSON backup/import/reset, 3-step iPhone + Google Calendar guide.
  - `src/App.tsx`, `src/main.tsx` — root tab router, `AppStateProvider`, PWA service worker registration.

---

### Task 1: Project Scaffolding, PWA Setup, Domain Types & Vietnamese Seed Data

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `src/test/setup.ts`, `index.html`, `src/index.css`
- Create: `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/apple-touch-icon.png`
- Create: `src/types/domain.ts`, `src/data/exercises.ts`, `src/data/foods.ts`
- Test: `src/data/__tests__/seedIntegrity.test.ts`

**Interfaces:**
- Consumes: none (foundation task).
- Produces:
  - `SCHEMA_VERSION = 1`, `STORAGE_KEY = 'bk_gym_companion_v1'`
  - Types in `src/types/domain.ts`: `PhaseNumber`, `GoalMode`, `SessionsPerWeek`, `MealSlotId`, `DayFilterMode`, `FoodRole`, `FoodContext`, `PortionSize`, `Weekday`, `NutritionStatus`, `Exercise`, `WorkoutSetTarget`, `WorkoutTemplate`, `WeeklySlot`, `FoodItem`, `MealTemplate`, `NutritionLogEntry`, `CompletedSet`, `CompletedExercise`, `WorkoutRecord`, `WeightLog`, `DailyHabits`, `UserProfile`, `ScheduleState`, `UiPreferences`, `AppState`
  - Exports in `src/data/exercises.ts`: `WARMUP_CHECKLIST: string[]`, `PHASE_DEFINITIONS: Record<PhaseNumber, { number: PhaseNumber; title: string; weekRange: [number, number]; defaultSessions: SessionsPerWeek; defaultGoal: GoalMode; repRestNote: string; intensityNote: string }>`, `EXERCISES: Exercise[]`, `EXERCISES_BY_ID: Record<string, Exercise>`, `WORKOUT_TEMPLATES: WorkoutTemplate[]`, `WORKOUT_TEMPLATES_BY_ID: Record<string, WorkoutTemplate>`
  - Exports in `src/data/foods.ts`: `PORTION_SIZE_MULTIPLIERS: Record<PortionSize, number>` (`small: 0.7, medium: 1.0, large: 1.4`), `RICE_BOWL_FOOD_ID: string`, `FOODS: FoodItem[]`, `FOODS_BY_ID: Record<string, FoodItem>`, `MEAL_TEMPLATES: MealTemplate[]`

- [ ] **Step 1: Initialize git repo and scaffold Vite + React + TS + Tailwind v4 + Vitest + PWA config files**
  Run `git init` in `C:\Users\Windows\.gemini\antigravity\scratch\gym-companion` (keep existing `docs/`), create `package.json` with scripts `dev`, `build`, `preview`, `test` (`vitest run`), `typecheck` (`tsc --noEmit`), and install `react`, `react-dom`, `lucide-react` plus devDeps `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`, `tailwindcss`, `@tailwindcss/vite`, `vite-plugin-pwa`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`. Create `tsconfig.json` (strict, `jsx: react-jsx`, `types: ["vite-plugin-pwa/client"]`), `vite.config.ts` (`base: './'`, React plugin, Tailwind plugin, `VitePWA` with manifest `name: "BK Gym Coach"`, `short_name: "Gym Coach"`, `lang: "vi"`, `display: "standalone"`, `theme_color: "#0f172a"`, `background_color: "#0f172a"`, icons `192`/`512`), `vitest.config.ts` (`environment: 'jsdom'`, `setupFiles: ['./src/test/setup.ts']`), `src/test/setup.ts`, `index.html` (`lang="vi"`, `viewport-fit=cover`, `apple-mobile-web-app-capable`, `apple-touch-icon`), and `src/index.css` (Tailwind v4 `@import "tailwindcss";` + `@custom-variant dark (&:where(.dark, .dark *));` + safe-area utility classes).

- [ ] **Step 2: Generate valid PWA PNG icons**
  Run a quick Node script using built-in `zlib` (no extra deps) to write valid solid-slate + emerald dumbbell-emblem PNG files to `public/icons/icon-192.png` (`192×192`), `public/icons/icon-512.png` (`512×512`), and `public/icons/apple-touch-icon.png` (`180×180`). Verify each file is non-empty and has PNG magic bytes.

- [ ] **Step 3: Write the failing seed-integrity test in `src/data/__tests__/seedIntegrity.test.ts`**
  ```ts
  import { describe, expect, it } from 'vitest';
  import { EXERCISES, EXERCISES_BY_ID, PHASE_DEFINITIONS, WORKOUT_TEMPLATES } from '../exercises';
  import { FOODS, FOODS_BY_ID, MEAL_TEMPLATES, PORTION_SIZE_MULTIPLIERS, RICE_BOWL_FOOD_ID } from '../foods';

  describe('seed data integrity', () => {
    it('contains valid bilingual exercises and alternative references', () => {
      expect(EXERCISES.length).toBeGreaterThanOrEqual(20);
      for (const ex of EXERCISES) {
        expect(ex.nameVi.length).toBeGreaterThan(0);
        expect(ex.nameEn.length).toBeGreaterThan(0);
        for (const altId of ex.alternativeIds) {
          expect(EXERCISES_BY_ID[altId]).toBeDefined();
        }
      }
      for (const tpl of WORKOUT_TEMPLATES) {
        expect(tpl.exercises.length).toBeGreaterThanOrEqual(4);
        for (const item of tpl.exercises) {
          expect(EXERCISES_BY_ID[item.exerciseId]).toBeDefined();
        }
      }
      expect(Object.keys(PHASE_DEFINITIONS)).toEqual(['1', '2', '3', '4']);
    });

    it('contains balanced Vietnamese foods and valid meal templates', () => {
      expect(FOODS_BY_ID[RICE_BOWL_FOOD_ID]).toBeDefined();
      expect(PORTION_SIZE_MULTIPLIERS).toEqual({ small: 0.7, medium: 1.0, large: 1.4 });
      const home = FOODS.filter((f) => f.context === 'home');
      const outside = FOODS.filter((f) => f.context === 'outside');
      const convenient = FOODS.filter((f) => f.context === 'convenient');
      expect(home.length).toBeGreaterThanOrEqual(12);
      expect(home.length).toBeLessThanOrEqual(16);
      expect(outside.length).toBeGreaterThanOrEqual(18);
      expect(outside.length).toBeLessThanOrEqual(22);
      expect(convenient.length).toBeGreaterThanOrEqual(10);
      for (const meal of MEAL_TEMPLATES) {
        expect(meal.itemIds.length).toBeGreaterThan(0);
        for (const id of meal.itemIds) {
          expect(FOODS_BY_ID[id]).toBeDefined();
        }
      }
      for (const slot of ['breakfast', 'lunch', 'snack', 'dinner']) {
        expect(MEAL_TEMPLATES.filter((m) => m.slot === slot).length).toBeGreaterThanOrEqual(2);
      }
    });
  });
  ```

- [ ] **Step 4: Run test to verify it fails**
  Run: `npx vitest run src/data/__tests__/seedIntegrity.test.ts`
  Expected: FAIL (modules `../exercises` and `../foods` not found).

- [ ] **Step 5: Implement `src/types/domain.ts`, `src/data/exercises.ts`, and `src/data/foods.ts`**
  - Define exact interfaces in `src/types/domain.ts`:
    - `UserProfile`: `{ birthYear: number; heightCm: number; startWeightKg: number; currentWeightKg: number; targetWeightKg: number; startDate: string; defaultDayMode: DayFilterMode; goalMode: GoalMode; waterTargetMl: number; manualMacroOverride: { enabled: boolean; calories: number; proteinG: number; carbsG: number; fatG: number } }`
    - `ScheduleState`: `{ currentPhase: PhaseNumber; dismissedPhasePromptForPhase: PhaseNumber | null; examWeekMode: boolean; sessionsPerWeek: SessionsPerWeek; defaultStartTime: string; defaultEndTime: string; weeklySlots: WeeklySlot[]; savedSlotsBeforeExam: WeeklySlot[] | null; abAnchorWeekMonday: string; lastDeloadWeekMonday: string | null; weeklyTargetsByWeek: Record<string, number> }`
    - `WeeklySlot`: `{ id: string; weekday: Weekday; templateId: string; startTime: string; endTime: string }`
    - `WorkoutRecord`: `{ id: string; date: string; templateId: string; title: string; durationMinutes: number; totalVolumeKg: number; exercises: CompletedExercise[]; completedAt: string }`
    - `MealTemplate`: `{ id: string; slot: MealSlotId; title: string; context: FoodContext; itemIds: string[] }`
    - `FoodItem`: `{ id: string; name: string; servingLabel: string; role: FoodRole; context: FoodContext; calories: number; proteinG: number; carbsG: number; fatG: number; muscleNote: string; homeCategory?: 'rice' | 'savory' | 'soup_veg'; isCustom?: boolean }`
    - `NutritionLogEntry`: `{ id: string; foodId: string | null; name: string; servingLabel: string; slot: MealSlotId; context: FoodContext; multiplier: number; calories: number; proteinG: number; carbsG: number; fatG: number; loggedAt: string; isHomeComposed?: boolean }`
    - `AppState`: `{ schemaVersion: 1; profile: UserProfile; schedule: ScheduleState; workoutHistory: WorkoutRecord[]; nutritionLogsByDate: Record<string, NutritionLogEntry[]>; customFoods: FoodItem[]; weightLogs: WeightLog[]; dailyHabitsByDate: Record<string, DailyHabits>; uiPreferences: UiPreferences }`
  - Populate `src/data/exercises.ts` with workout template IDs used by Task 3: `fb_compact_a`, `fb_compact_b` (2-day/exam), `fb_a`, `fb_b` (3-day A/B), `upper_a`, `lower_a`, `upper_b`, `lower_b` (4-day), `ppl_push`, `ppl_pull`, `ppl_legs`, `ul5_upper`, `ul5_lower` (5-day). Include realistic gym sets/reps/restSeconds and swap alternatives (`barbell_squat` ↔ `goblet_squat` ↔ `leg_press`, etc.).
  - Populate `src/data/foods.ts` with 14 `home` foods (`com_trang` + savory dishes like thịt kho trứng, thịt luộc, cá kho, gà kho gừng, trứng chiên, đậu hũ sốt cà, đậu hũ nhồi thịt, bò xào hành tây, tôm rim + canh/rau), 18 `outside` meals (cơm gà xé thêm thịt, cơm tấm sườn trứng, phở bò tái nạm, bún bò huế, bánh mì ốp la 2 trứng, hủ tiếu thịt bằm, cơm sườn bì chả, bún thịt nướng, cơm cá kho, cháo gà xé…), 10 `convenient` items (ức gà luộc sẵn, trứng luộc, Whey Protein, sữa tươi không đường 180ml, sữa đậu nành ít đường, chuối, sữa chua Hy Lạp/ít đường, yến mạch, bơ đậu phộng, bánh mì đen/trứng), and 2–3 `MEAL_TEMPLATES` per slot.

- [ ] **Step 6: Run seed test and typecheck**
  Run: `npx vitest run src/data/__tests__/seedIntegrity.test.ts && npm run typecheck`
  Expected: PASS, 0 TypeScript errors.

- [ ] **Step 7: Commit**
  ```bash
  git add .
  git commit -m "chore: scaffold PWA project, domain types, and Vietnamese seed data"
  ```

---

### Task 2: Local Date Utils & Nutrition Calculator

**Files:**
- Create: `src/lib/dateUtils.ts`
- Create: `src/lib/nutritionCalculator.ts`
- Test: `src/lib/__tests__/nutritionCalculator.test.ts`

**Interfaces:**
- Consumes: `UserProfile`, `SessionsPerWeek`, `FoodItem`, `MealTemplate`, `MealSlotId`, `NutritionLogEntry`, `NutritionStatus`, `PortionSize` from `src/types/domain.ts`; `PORTION_SIZE_MULTIPLIERS`, `RICE_BOWL_FOOD_ID` from `src/data/foods.ts`.
- Produces:
  - `src/lib/dateUtils.ts`:
    - `toLocalDateString(date: Date): string`
    - `parseLocalDate(dateStr: string): Date`
    - `getIsoWeekMonday(dateStr: string): string`
    - `addDays(dateStr: string, days: number): string`
    - `diffDays(fromDateStr: string, toDateStr: string): number`
    - `diffWeeks(fromMondayStr: string, toMondayStr: string): number`
    - `getWeekday(dateStr: string): Weekday`
    - `getCurrentWeekNumber(startDateStr: string, todayStr: string): number`
  - `src/lib/nutritionCalculator.ts`:
    - `MacroTargets = { calories: number; proteinG: number; carbsG: number; fatG: number }`
    - `DailyTotals = MacroTargets`
    - `NutritionEvaluation = { status: NutritionStatus; label: string; calorieRatio: number; proteinRatio: number; deficit: MacroTargets; surplusCalories: number }`
    - `HomeMealInput = { slot: MealSlotId; riceBowls: number; dishes: Array<{ foodId: string; size: PortionSize }>; soupVegId?: string | null; loggedAt?: string }`
    - `calculateMacroTargets(profile: UserProfile, activeSessionsPerWeek: SessionsPerWeek, currentYear?: number): MacroTargets`
    - `summarizeDailyNutrition(entries: NutritionLogEntry[]): DailyTotals`
    - `evaluateDailyNutrition(totals: DailyTotals, targets: MacroTargets): NutritionEvaluation`
    - `recommendCatchUpFoods(foods: FoodItem[], evaluation: NutritionEvaluation, limit?: number): FoodItem[]`
    - `rankOutsideMealTemplates(templates: MealTemplate[], foodsById: Record<string, FoodItem>, slot: MealSlotId, evaluation: NutritionEvaluation): MealTemplate[]`
    - `composeHomeMeal(input: HomeMealInput, foodsById: Record<string, FoodItem>): NutritionLogEntry`

- [ ] **Step 1: Write the failing unit tests in `src/lib/__tests__/nutritionCalculator.test.ts`**
  Include tests asserting:
  - `toLocalDateString(new Date(2026, 11, 26, 0, 30, 0))` equals `'2026-12-26'` (Review Focus #1).
  - `calculateMacroTargets` for `{ birthYear: 2007, heightCm: 164, currentWeightKg: 55, goalMode: 'lean_bulk', manualMacroOverride: { enabled: false, ... } }`, `3` sessions, `currentYear = 2026` returns `{ calories: 2480, proteinG: 105, fatG: 69, carbsG: 360 }`.
  - `4` sessions returns `2550` kcal; `mini_cut` subtracts `500` relative to `lean_bulk` (i.e. `-250` from TDEE); `manualMacroOverride.enabled = true` returns exact override values.
  - `summarizeDailyNutrition` multiplies each entry's base macros by `multiplier` and rounds cleanly.
  - `evaluateDailyNutrition` covers all 4 statuses:
    - `(1850, 78)` vs `(2480, 105)` → `'under'`, `deficit.calories === 630`, `deficit.proteinG === 27`.
    - `(2900, 75)` vs `(2480, 105)` → `'low_protein_high_cal'` (Review Focus #4), `deficit.proteinG === 30`.
    - `(2480, 105)` vs `(2480, 105)` → `'on_target'`.
    - `(2900, 115)` vs `(2480, 105)` → `'over'`, `surplusCalories === 420`.
  - `recommendCatchUpFoods`: never returns `context === 'home'`; under `'low_protein_high_cal'`, returns top items sorted strictly descending by `proteinG / calories`; under `'under'` with protein deficit, puts high-protein outside/convenient foods first.
  - `rankOutsideMealTemplates`: puts higher-protein template ahead when `evaluation.deficit.proteinG > 0`.
  - `composeHomeMeal`: `2` bowls of rice + 1 savory dish at `large` (`1.4x`) + 1 soup/veg returns a single `NutritionLogEntry` with `isHomeComposed: true`, `context: 'home'`, `multiplier: 1`, and macros equal to the exact rounded sum.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/lib/__tests__/nutritionCalculator.test.ts`
  Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `src/lib/dateUtils.ts` and `src/lib/nutritionCalculator.ts`**
  - In `dateUtils.ts`, construct/format dates strictly with local `getFullYear()`, `getMonth() + 1`, `getDate()` — never `toISOString().slice(0, 10)`.
  - In `nutritionCalculator.ts`, use Mifflin-St Jeor male (`10*w + 6.25*h - 5*age + 5`), activity factors `{ 2: 1.42, 3: 1.50, 4: 1.55, 5: 1.62 }`, goal offsets `{ lean_bulk: 250, maintain: 0, mini_cut: -250 }`, round calories to nearest `10`, protein `round(1.9 * w)`, fat `round(kcal * 0.25 / 9)`, carbs `max(0, round((kcal - p*4 - f*9) / 4))`.
  - Status precedence in `evaluateDailyNutrition`: if `calorieRatio < 0.9` → `'under'`; else if `proteinRatio < 0.9` → `'low_protein_high_cal'`; else if `calorieRatio > 1.12` → `'over'`; else `'on_target'`. Vietnamese labels: `'Chưa đủ chất'`, `'Đủ calo nhưng thiếu đạm'`, `'Đủ chất / Đạt mục tiêu'`, `'Vượt nhẹ mục tiêu'`.
  - `composeHomeMeal` scales rice by `riceBowls`, each dish by `PORTION_SIZE_MULTIPLIERS[dish.size]`, and optional `soupVegId` by `1`, building a readable `name` and `servingLabel`.

- [ ] **Step 4: Run tests and typecheck**
  Run: `npx vitest run src/lib/__tests__/nutritionCalculator.test.ts && npm run typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/lib/dateUtils.ts src/lib/nutritionCalculator.ts src/lib/__tests__/nutritionCalculator.test.ts
  git commit -m "feat: add local date utils and nutrition calculator"
  ```

---

### Task 3: Weekly Schedule Engine, Phase Prompts & Streak Calculator

**Files:**
- Create: `src/lib/scheduleEngine.ts`
- Test: `src/lib/__tests__/scheduleEngine.test.ts`

**Interfaces:**
- Consumes: `PhaseNumber`, `SessionsPerWeek`, `Weekday`, `WeeklySlot`, `ScheduleState`, `WorkoutRecord`, `NutritionLogEntry` from `src/types/domain.ts`; `PHASE_DEFINITIONS` from `src/data/exercises.ts`; date helpers from `src/lib/dateUtils.ts`.
- Produces:
  - `getDefaultWeekdays(sessionsPerWeek: SessionsPerWeek): Weekday[]`
  - `getSplitTemplateIds(sessionsPerWeek: SessionsPerWeek): string[]`
  - `buildWeeklySlots(sessionsPerWeek: SessionsPerWeek, defaultStartTime?: string, defaultEndTime?: string): WeeklySlot[]`
  - `resolveWorkoutForDate(schedule: ScheduleState, dateStr: string): { slot: WeeklySlot; templateId: string; isExamMode: boolean; isDeloadSuggested: boolean } | null`
  - `toggleExamWeekMode(schedule: ScheduleState, enabled: boolean, todayStr: string): ScheduleState`
  - `updateSessionsPerWeek(schedule: ScheduleState, sessionsPerWeek: SessionsPerWeek, todayStr: string): ScheduleState`
  - `getPhaseAdvancePrompt(schedule: ScheduleState, startDateStr: string, todayStr: string): { suggestedPhase: PhaseNumber; currentWeek: number; label: string } | null`
  - `shouldSuggestDeload(schedule: ScheduleState, todayStr: string): boolean`
  - `computeStreaks(schedule: ScheduleState, workoutHistory: WorkoutRecord[], nutritionLogsByDate: Record<string, NutritionLogEntry[]>, startDateStr: string, todayStr: string): { weeklyStreak: number; dailyCheckInStreak: number; completedThisWeek: number; targetThisWeek: number }`

- [ ] **Step 1: Write the failing unit tests in `src/lib/__tests__/scheduleEngine.test.ts`**
  Include tests asserting:
  - `getDefaultWeekdays`: `2 → [1, 4]`, `3 → [1, 3, 5]`, `4 → [1, 2, 4, 5]`, `5 → [1, 2, 3, 5, 6]`.
  - `getSplitTemplateIds`: `2 → ['fb_compact_a', 'fb_compact_b']`, `3 → ['fb_a', 'fb_b', 'fb_a']`, `4 → ['upper_a', 'lower_a', 'upper_b', 'lower_b']`, `5 → ['ul5_upper', 'ul5_lower', 'ppl_push', 'ppl_pull', 'ppl_legs']`.
  - `resolveWorkoutForDate` for 3-day Full Body alternates Week 1 (`fb_a`, `fb_b`, `fb_a`) and Week 2 (`fb_b`, `fb_a`, `fb_b`) based on `diffWeeks(abAnchorWeekMonday, monday) % 2`.
  - `toggleExamWeekMode`: enabling saves current `weeklySlots`, replaces with 2 compact Full Body slots on `[1, 4]`, sets `weeklyTargetsByWeek[currentMonday] = 2`, keeps original `sessionsPerWeek`; disabling restores `savedSlotsBeforeExam` and updates `weeklyTargetsByWeek[currentMonday]` back to `sessionsPerWeek`.
  - `getPhaseAdvancePrompt`: returns Phase 2 prompt at Week 5 (when `currentPhase === 1`), Phase 3 at Week 17, Phase 4 at Week 37, and `null` if `dismissedPhasePromptForPhase` matches or already in that phase.
  - `shouldSuggestDeload`: returns `true` after `>= 6` weeks in Phase 3 since `lastDeloadWeekMonday ?? abAnchorWeekMonday`.
  - `computeStreaks` (Review Focus #1 & #2):
    - Past week completed `2/2` during `examWeekMode` stays counted in `weeklyStreak` after toggling back to `3/week` or upgrading to `4/week`.
    - Partial first week where `startDateStr` is Friday (`weekday === 5`) with `0` or `1` completed workouts does NOT break `weeklyStreak`.
    - `dailyCheckInStreak` counts consecutive local `YYYY-MM-DD` dates with either a workout or a nutrition entry.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/lib/__tests__/scheduleEngine.test.ts`
  Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/lib/scheduleEngine.ts`**
  Keep every function pure and immutable. In `computeStreaks`, walk backwards from the current week Monday; current week contributes `+1` once `completedThisWeek >= targetThisWeek` (and never breaks the streak while in progress); past weeks check `completed >= (weeklyTargetsByWeek[monday] ?? schedule.sessionsPerWeek)`, exempting the very first week if `startDate` falls on Thursday–Sunday (`getWeekday(startDateStr) >= 4 || getWeekday(startDateStr) === 0`).

- [ ] **Step 4: Run tests and typecheck**
  Run: `npx vitest run src/lib/__tests__/scheduleEngine.test.ts && npm run typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/lib/scheduleEngine.ts src/lib/__tests__/scheduleEngine.test.ts
  git commit -m "feat: add weekly schedule engine, exam mode, and streak logic"
  ```

---

### Task 4: Google Calendar Deep Links & RFC 5545 `.ics` Exporter

**Files:**
- Create: `src/lib/calendarExporter.ts`
- Test: `src/lib/__tests__/calendarExporter.test.ts`

**Interfaces:**
- Consumes: `ScheduleState`, `Weekday`, `WorkoutTemplate`, `PhaseNumber` from `src/types/domain.ts`; `WORKOUT_TEMPLATES_BY_ID`, `EXERCISES_BY_ID`, `PHASE_DEFINITIONS` from `src/data/exercises.ts`; date helpers from `src/lib/dateUtils.ts`.
- Produces:
  - `GOOGLE_CALENDAR_IMPORT_URL = 'https://calendar.google.com/calendar/u/0/r/settings/export'`
  - `normalizeTimeRange(startTime: string, endTime: string): { startTime: string; endTime: string }`
  - `escapeIcsText(value: string): string`
  - `foldIcsLine(line: string): string`
  - `formatExerciseSummary(template: WorkoutTemplate, phase: PhaseNumber): string`
  - `generateWeeklyIcs(schedule: ScheduleState, todayStr: string): string`
  - `buildGoogleCalendarEventUrl(params: { title: string; weekday: Weekday; startTime: string; endTime: string; details: string; interval?: 1 | 2; anchorDateStr: string }): string`

- [ ] **Step 1: Write the failing unit tests in `src/lib/__tests__/calendarExporter.test.ts`**
  Include tests asserting:
  - `escapeIcsText('a,b;c\\d\ne')` equals `'a\\,b\\;c\\\\d\\ne'`.
  - `foldIcsLine` wraps UTF-8 strings longer than 75 bytes with `\r\n ` without splitting multi-byte Vietnamese code points.
  - `normalizeTimeRange('18:00', '17:00')` clamps to `{ startTime: '18:00', endTime: '19:00' }` (Review Focus #3).
  - `generateWeeklyIcs`:
    - Uses `\r\n` CRLF endings throughout, contains `BEGIN:VTIMEZONE`, `TZID:Asia/Ho_Chi_Minh`, `TZOFFSETTO:+0700`.
    - Contains `TRIGGER:-PT30M` and `TRIGGER:-PT10M` inside `VALARM` blocks for every `VEVENT`.
    - For 3-day alternating `Full Body A/B`, emits **6** `VEVENT`s, each with `RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=...`, anchored accurately to Week A / Week B parity from `schedule.abAnchorWeekMonday`.
    - For 4-day `Upper / Lower`, emits **4** `VEVENT`s with `RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=...`.
    - Guards `endTime <= startTime` without producing negative duration (Review Focus #3).
  - `buildGoogleCalendarEventUrl`: parses with `new URL(...)`, origin + pathname equal `https://calendar.google.com/calendar/render`, `action=TEMPLATE`, `ctz=Asia/Ho_Chi_Minh`, `dates` matches `/^\d{8}T\d{6}\/\d{8}T\d{6}$/`, `recur` equals `RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=MO` (or `INTERVAL=2`), `text` & `details` match inputs.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/lib/__tests__/calendarExporter.test.ts`
  Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/lib/calendarExporter.ts`**
  Use UTF-8 byte counting (`TextEncoder`) when folding lines to `<= 75` octets by code point so Vietnamese characters are never torn mid-sequence. Map JS weekdays `[0..6]` to RFC 5545 `['SU','MO','TU','WE','TH','FR','SA']`. When `sessionsPerWeek === 3` and `!examWeekMode`, pair Week A and Week B occurrences cleanly (offsetting Week B's `DTSTART` by `+7` days relative to Week A's anchor Monday).

- [ ] **Step 4: Run tests and typecheck**
  Run: `npx vitest run src/lib/__tests__/calendarExporter.test.ts && npm run typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/lib/calendarExporter.ts src/lib/__tests__/calendarExporter.test.ts
  git commit -m "feat: add Google Calendar deep links and RFC 5545 .ics exporter"
  ```

---

### Task 5: Versioned Storage, JSON Backup Validation & `AppStateContext`

**Files:**
- Create: `src/lib/storage.ts`
- Create: `src/context/AppStateContext.tsx`
- Test: `src/lib/__tests__/storage.test.ts`

**Interfaces:**
- Consumes: `AppState`, `UserProfile`, `WeightLog`, `NutritionLogEntry`, `WorkoutRecord`, `FoodItem`, `PhaseNumber`, `GoalMode`, `SessionsPerWeek`, `DayFilterMode`, `WeeklySlot` from `src/types/domain.ts`; `SCHEMA_VERSION`, `STORAGE_KEY`; helpers from `dateUtils.ts` and `scheduleEngine.ts`.
- Produces:
  - `src/lib/storage.ts`:
    - `createInitialState(todayStr?: string): AppState`
    - `loadState(storage?: Storage, todayStr?: string): { state: AppState; recoveredFromError: boolean }`
    - `saveState(state: AppState, storage?: Storage): boolean`
    - `exportBackupJson(state: AppState): string`
    - `validateAndParseBackup(rawJson: string): { ok: true; state: AppState } | { ok: false; error: string }`
    - `syncLatestWeightToProfile(profile: UserProfile, weightLogs: WeightLog[]): UserProfile`
  - `src/context/AppStateContext.tsx`:
    - `AppStateProvider`
    - `useAppState()` returning `{ state, todayStr, macroTargets, activeSessionsPerWeek, recoveredFromError, actions }` with typed mutations for logging/editing/deleting nutrition entries, custom foods, water/sleep, workouts, schedule edits, exam mode, phase transitions/dismissal, weigh-ins, profile/theme updates, backup import, and full reset.

- [ ] **Step 1: Write the failing unit tests in `src/lib/__tests__/storage.test.ts`**
  Include tests asserting:
  - `createInitialState('2026-12-26')` initializes `schemaVersion: 1`, `birthYear: 2007`, `heightCm: 164`, `startWeightKg: 55`, `currentWeightKg: 55`, `targetWeightKg: 63`, `defaultDayMode: 'home_and_out'`, `currentPhase: 1`, `sessionsPerWeek: 3`, `defaultStartTime: '17:00'`, `defaultEndTime: '18:00'`, and `weeklyTargetsByWeek` seeded for current week Monday.
  - `saveState` + `loadState` round-trip via `bk_gym_companion_v1`.
  - Corrupt JSON in `localStorage` returns `recoveredFromError: true` with valid initial state and does not throw (Review Focus #5).
  - `validateAndParseBackup`: accepts valid `exportBackupJson(state)`; rejects malformed JSON, `schemaVersion: 99`, or missing `profile`/`schedule`/`workoutHistory` with `{ ok: false, error }` (Review Focus #5).
  - `syncLatestWeightToProfile`: picks the entry with latest `date` (not just array tail), and falls back to `profile.startWeightKg` when `weightLogs` becomes empty.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/lib/__tests__/storage.test.ts`
  Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/lib/storage.ts` and `src/context/AppStateContext.tsx`**
  - `validateAndParseBackup` checks object shape, `schemaVersion === SCHEMA_VERSION`, required keys (`profile`, `schedule`, `workoutHistory`, `nutritionLogsByDate`, `customFoods`, `weightLogs`, `dailyHabitsByDate`, `uiPreferences`), and basic field types (`number`, `boolean`, `Array.isArray`).
  - `AppStateContext` computes `todayStr` with `toLocalDateString(new Date())`, derives `activeSessionsPerWeek` (`schedule.examWeekMode ? 2 : schedule.sessionsPerWeek`), derives `macroTargets` via `calculateMacroTargets`, persists on state change via `saveState`, and toggles `document.documentElement.classList.toggle('dark', state.uiPreferences.theme === 'dark')`.

- [ ] **Step 4: Run tests and typecheck**
  Run: `npx vitest run src/lib/__tests__/storage.test.ts && npm run typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/lib/storage.ts src/context/AppStateContext.tsx src/lib/__tests__/storage.test.ts
  git commit -m "feat: add versioned storage, backup validator, and AppStateContext"
  ```

---

### Task 6: Responsive Shell, Audio/Notification Utilities & Tab 1 `Hôm nay`

**Files:**
- Create: `src/lib/audioChime.ts`
- Create: `src/hooks/useBrowserReminders.ts`
- Create: `src/components/Layout.tsx`
- Create: `src/components/TodayTab.tsx`
- Test: `src/components/__tests__/TodayTab.test.tsx`

**Interfaces:**
- Consumes: `useAppState` from `src/context/AppStateContext.tsx`; helpers from `nutritionCalculator.ts` & `scheduleEngine.ts`; `FOODS` & `WORKOUT_TEMPLATES_BY_ID`.
- Produces:
  - `audioChime.ts`: `unlockAudio(): void`, `playRestCompleteChime(): void`
  - `useBrowserReminders.ts`: `useBrowserReminders(schedule: ScheduleState, enabled: boolean, todayStr: string): { supported: boolean; permission: NotificationPermission | 'unsupported'; requestPermission: () => Promise<NotificationPermission | 'unsupported'> }`
  - `Layout.tsx`: `TabId = 'today' | 'schedule' | 'nutrition' | 'progress'`, `Layout({ activeTab, onChangeTab, children })`
  - `TodayTab.tsx`: `TodayTab({ onStartWorkout: (templateId: string) => void; onNavigateTab: (tab: TabId) => void })`

- [ ] **Step 1: Write the failing component tests in `src/components/__tests__/TodayTab.test.tsx`**
  Verify:
  - Renders current phase (`Giai đoạn 1`), week progress (`Tuần X/52`), today's workout title (on a workout day) and `"Bắt đầu tập"` button calling `onStartWorkout`.
  - Shows 4-state nutrition status (`Chưa đủ chất` initially) with macro progress bars and `2–3` quick catch-up buttons (excluding home foods); clicking a catch-up button adds the entry and updates consumed calories/protein immediately.
  - Water `+250 ml` button increments daily water intake; entering sleep `< 6` hours displays the gentle reduce-intensity advisory.
  - When a phase-advance prompt exists, renders banner with `[Chuyển ngay]` and `[Để sau]` buttons.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/components/__tests__/TodayTab.test.tsx`
  Expected: FAIL (component not found).

- [ ] **Step 3: Implement `audioChime.ts`, `useBrowserReminders.ts`, `Layout.tsx`, and `TodayTab.tsx`**
  - `audioChime.ts`: lazy-create `AudioContext` only inside `unlockAudio()` (called from user gesture), gracefully no-op if unavailable; play short soft double-beep and call `navigator.vibrate?.([120, 60, 120])`.
  - `useBrowserReminders.ts`: check `'Notification' in window`; schedule deduplicated reminders at 30m and 10m before today's workout while open on desktop.
  - `Layout.tsx`: fixed left sidebar on `md:` desktop with `max-w-5xl` main container; fixed bottom bar on mobile with `min-h-[44px]` buttons and `env(safe-area-inset-bottom)` padding.
  - `TodayTab.tsx`: dashboard cards for streak/week summary, phase banner (if due), workout card (or recovery checklist on rest day), 4-state nutrition evaluation card + quick-add catch-up buttons, water & sleep quick controls.

- [ ] **Step 4: Run tests and typecheck**
  Run: `npx vitest run src/components/__tests__/TodayTab.test.tsx && npm run typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/lib/audioChime.ts src/hooks/useBrowserReminders.ts src/components/Layout.tsx src/components/TodayTab.tsx src/components/__tests__/TodayTab.test.tsx
  git commit -m "feat: add responsive shell, audio/notification helpers, and Today tab"
  ```

---

### Task 7: Tab 2 `Lịch & Tập` — Schedule Builder, Google Calendar Sync & Live Workout Runner

**Files:**
- Create: `src/components/ScheduleTab.tsx`
- Create: `src/components/WorkoutRunner.tsx`
- Test: `src/components/__tests__/ScheduleAndWorkout.test.tsx`

**Interfaces:**
- Consumes: `useAppState`, `scheduleEngine.ts`, `calendarExporter.ts`, `audioChime.ts`, `useBrowserReminders.ts`, `EXERCISES_BY_ID`, `WORKOUT_TEMPLATES_BY_ID`, `WARMUP_CHECKLIST`, `PHASE_DEFINITIONS`.
- Produces:
  - `ScheduleTab({ activeWorkoutId: string | null; onStartWorkout: (templateId: string) => void; onExitWorkout: () => void })`
  - `WorkoutRunner({ templateId: string; onFinish: (record: WorkoutRecord) => void; onCancel: () => void })`

- [ ] **Step 1: Write the failing component tests in `src/components/__tests__/ScheduleAndWorkout.test.tsx`**
  Verify:
  - Changing sessions per week from `3` to `4` updates displayed workout slots to 4 days (`Upper / Lower`).
  - Toggling `"Chế độ Tuần thi (2 buổi)"` switches to 2 compact Full Body slots; toggling back restores the previous schedule.
  - Google Calendar section displays `"Tải file lịch cho Google Lịch (.ics)"`, an external link to `https://calendar.google.com/calendar/u/0/r/settings/export`, and per-slot `+ Google Lịch` anchor links (with `Tuần A` and `Tuần B` options when in alternating 3-day Full Body A/B mode).
  - `WorkoutRunner`: renders bilingual exercise names, lets user swap an exercise for an alternative, ticking a set calls `unlockAudio` and opens the sticky rest countdown timer (`-15s`, `+15s`, `Tạm dừng`, `Bỏ qua`), and clicking `"Hoàn thành buổi tập"` calls `onFinish` with computed `totalVolumeKg`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/components/__tests__/ScheduleAndWorkout.test.tsx`
  Expected: FAIL (components not found).

- [ ] **Step 3: Implement `ScheduleTab.tsx` and `WorkoutRunner.tsx`**
  - `ScheduleTab.tsx`: session count selector (`2/3/4/5`), `examWeekMode` switch, editable weekday (warning if two slots pick the same weekday) & `startTime`/`endTime` per slot + `"Áp dụng khung giờ cho tất cả các buổi"`, Google Calendar card (`.ics` Blob download + direct Import link + tip to create sub-calendar **`Tập Gym`**), per-slot `+ Google Lịch` buttons (with A/B pair for 3-day Full Body), PC notification toggle (showing Google Calendar fallback message when `Notification` is unsupported).
  - `WorkoutRunner.tsx`: collapsible warm-up checklist, exercise cards showing previous session's best/last weight & reps, swap-exercise inline picker, set table (`kg`, `rep`, tick button), sticky bottom rest timer bar with `-15s`/`+15s`/`Tạm dừng`/`Bỏ qua` & Web Audio chime on `00:00`, and finish summary saving `WorkoutRecord` (calculating volume and flagging new PRs).

- [ ] **Step 4: Run tests and typecheck**
  Run: `npx vitest run src/components/__tests__/ScheduleAndWorkout.test.tsx && npm run typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/components/ScheduleTab.tsx src/components/WorkoutRunner.tsx src/components/__tests__/ScheduleAndWorkout.test.tsx
  git commit -m "feat: add Schedule tab with Google Calendar sync and WorkoutRunner"
  ```

---

### Task 8: Tab 3 `Ăn uống` — Sticky Totals, Quick Home-Meal Builder & Dynamic Outside Suggestions

**Files:**
- Create: `src/components/HomeMealBuilder.tsx`
- Create: `src/components/NutritionTab.tsx`
- Test: `src/components/__tests__/NutritionTab.test.tsx`

**Interfaces:**
- Consumes: `useAppState`, `nutritionCalculator.ts`, `FOODS`, `MEAL_TEMPLATES`, `dateUtils.ts`.
- Produces:
  - `HomeMealBuilder({ slot: MealSlotId; foods: FoodItem[]; onLog: (entry: NutritionLogEntry) => void })`
  - `NutritionTab()`

- [ ] **Step 1: Write the failing component tests in `src/components/__tests__/NutritionTab.test.tsx`**
  Verify:
  - Logging a family home meal via `HomeMealBuilder` (select `2` bowls of rice + pick a savory dish at `Nhiều` + soup/veg → `"Ghi bữa cơm nhà"`) updates the sticky daily totals header immediately.
  - Switching a meal slot to `Ăn ngoài` displays ranked outside templates and clicking `"Đã ăn bữa này"` with `1.5x` selected adds scaled entries into today's log.
  - Filtering the muscle-building food library by role (`Đạm xây cơ`) and context (`Món ăn ngoài dễ gọi`) shows only matching items, and `+ Thêm vào hôm nay` logs them.
  - Submitting `"Thêm món tùy chỉnh"` with `"Lưu vào Món của riêng tôi"` persists the custom food so it appears in the library and today's log.
  - Day switcher (`<` / `>`) navigates dates, and deleting or adjusting multiplier on a logged item recalculates totals immediately.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/components/__tests__/NutritionTab.test.tsx`
  Expected: FAIL (components not found).

- [ ] **Step 3: Implement `HomeMealBuilder.tsx` and `NutritionTab.tsx`**
  - `HomeMealBuilder.tsx`: 3-tap builder — rice bowls (`1 / 1.5 / 2 / 2.5`), pick 1–2 savory home dishes with `Ít (0.7x) / Vừa (1.0x) / Nhiều (1.4x)` chips, optional soup/veggie chip, live macro preview, and `"Ghi bữa cơm nhà"` CTA calling `composeHomeMeal`.
  - `NutritionTab.tsx`: sticky macro summary + 4-state verdict + `< date >` switcher; day filter (`Cơm nhà + Ăn ngoài` | `Ăn ngoài cả ngày` | `Đồ tiện lợi / Bù nhanh`); 4 collapsible/clean meal cards (`Sáng`, `Trưa`, `Phụ / Trước tập`, `Tối`) each switchable between `Ăn ngoài (Gợi ý)` (using `rankOutsideMealTemplates`, `0.5x/1x/1.5x`, 1-tap log) and `Cơm nhà (Ghi nhanh)` (`HomeMealBuilder`); muscle food library with role & context filters; custom food form; grouped daily meal log with multiplier adjusters & delete buttons.

- [ ] **Step 4: Run tests and typecheck**
  Run: `npx vitest run src/components/__tests__/NutritionTab.test.tsx && npm run typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/components/HomeMealBuilder.tsx src/components/NutritionTab.tsx src/components/__tests__/NutritionTab.test.tsx
  git commit -m "feat: add Nutrition tab with family home-meal builder and gap suggestions"
  ```

---

### Task 9: Tab 4 `Tiến độ`, SVG Weight Chart, Full App Wiring & End-to-End Verification

**Files:**
- Create: `src/components/WeightChart.tsx`
- Create: `src/components/ProgressTab.tsx`
- Create: `src/App.tsx`
- Create: `src/main.tsx`
- Test: `src/components/__tests__/ProgressTab.test.tsx`

**Interfaces:**
- Consumes: `useAppState`, `storage.ts`, `scheduleEngine.ts`, `Layout.tsx`, `TodayTab.tsx`, `ScheduleTab.tsx`, `NutritionTab.tsx`, `PHASE_DEFINITIONS`, `EXERCISES_BY_ID`.
- Produces:
  - `WeightChart({ weightLogs: WeightLog[]; startDate: string; startWeightKg: number; targetWeightKg: number })`
  - `ProgressTab()`
  - Complete wired app in `src/App.tsx` and `src/main.tsx` (with `virtual:pwa-register` Service Worker registration).

- [ ] **Step 1: Write the failing component tests in `src/components/__tests__/ProgressTab.test.tsx`**
  Verify:
  - Logging a new morning weight adds the entry, updates the SVG chart, and updates `profile.currentWeightKg` (recalculating daily calorie/protein targets).
  - Switching phase or `goalMode` (`lean_bulk` / `maintain` / `mini_cut`) updates state cleanly.
  - Importing an invalid JSON backup displays a Vietnamese error message and leaves existing user data untouched; importing a valid backup asks confirmation before applying.
  - Theme toggle flips Dark/Light preference class on `document.documentElement`.
  - Renders the 3-step quick guide covering iPhone Safari Home Screen install, Google Calendar (`Tập Gym` sub-calendar) import, and PC ↔ iPhone JSON transfer.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/components/__tests__/ProgressTab.test.tsx`
  Expected: FAIL (component not found).

- [ ] **Step 3: Implement `WeightChart.tsx`, `ProgressTab.tsx`, `App.tsx`, and `main.tsx`**
  - `WeightChart.tsx`: responsive pure SVG line chart comparing actual logged weigh-ins (solid emerald line + dots) against the 52-week linear goal line (`startWeightKg` → `targetWeightKg`, dashed slate line), with clean axes and Vietnamese note about real-world Lean Bulk / Mini-Cut fluctuation.
  - `ProgressTab.tsx`: 4-phase roadmap cards + deload banner (when `shouldSuggestDeload`), weight logger + `WeightChart`, workout history list + PR table for main compounds, profile/settings form (birthYear, height, start/target weight, startDate, water target, manual macro override, default workout hours, Dark/Light toggle), JSON export/import with confirmation dialog + 2-step reset, and 3-step iPhone + Google Calendar guide.
  - `App.tsx`: wraps `Layout` + 4 tabs inside `AppStateProvider`, handles `onStartWorkout` handoff from `TodayTab` into `ScheduleTab`/`WorkoutRunner`, and renders a dismissible notice banner if `recoveredFromError` is `true`.
  - `main.tsx`: renders `<App />` and safely registers the PWA Service Worker via `registerSW` from `virtual:pwa-register` (only when supported in browser).

- [ ] **Step 4: Run full test suite, typecheck, and production PWA build**
  Run: `npm test && npm run typecheck && npm run build`
  Expected: All Vitest tests PASS, `tsc --noEmit` exits `0`, and `vite build` succeeds producing `dist/index.html`, `dist/manifest.webmanifest`, and `dist/sw.js` (with `public/icons/*.png` copied into `dist/icons/`).

- [ ] **Step 5: Commit**
  ```bash
  git add src/components/WeightChart.tsx src/components/ProgressTab.tsx src/App.tsx src/main.tsx src/components/__tests__/ProgressTab.test.tsx
  git commit -m "feat: add Progress tab, SVG weight chart, and wire full PWA"
  ```
