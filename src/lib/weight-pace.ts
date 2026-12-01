/**
 * Tempo zmiany wagi (kg/tydz.) → korekta kalorii. Czyste funkcje – testy w tests/weight-pace.test.mjs.
 * 1 kg tkanki ≈ 7700 kcal, więc 0,5 kg/tydz. ≈ 550 kcal dziennie.
 */

export type PaceGoal = 'cut' | 'maintain' | 'bulk';

export const KCAL_PER_KG = 7700;

export const PACE_OPTIONS: Record<'cut' | 'bulk', number[]> = {
  cut: [0.25, 0.5, 0.75, 1],
  bulk: [0.1, 0.25, 0.5],
};

export const DEFAULT_PACE: Record<'cut' | 'bulk', number> = { cut: 0.5, bulk: 0.25 };

export const PACE_LABELS: Record<number, string> = {
  0.1: 'powoli',
  0.25: 'spokojnie',
  0.5: 'zalecane',
  0.75: 'szybko',
  1: 'bardzo szybko',
};

/** Dzienna zmiana kcal dla tempa: ujemna przy redukcji, dodatnia przy masie, 0 przy utrzymaniu. */
export function dailyKcalDelta(goal: PaceGoal, paceKgPerWeek: number) {
  if (goal === 'maintain' || paceKgPerWeek <= 0) return 0;
  const delta = Math.round((paceKgPerWeek * KCAL_PER_KG) / 7 / 10) * 10;
  return goal === 'cut' ? -delta : delta;
}

/**
 * Cel kcal z tempa. Na redukcji nie schodzimy poniżej BMR (floored = true → pokaż ostrzeżenie).
 */
export function kcalForPace(tdee: number, bmr: number, goal: PaceGoal, paceKgPerWeek: number) {
  const raw = tdee + dailyKcalDelta(goal, paceKgPerWeek);
  const rounded = Math.round(raw / 10) * 10;
  const floor = Math.ceil(bmr / 10) * 10;
  if (goal === 'cut' && rounded < bmr) return { kcal: floor, floored: true };
  return { kcal: rounded, floored: false };
}

/** Ile tygodni do wagi docelowej; null, gdy brak celu albo cel w złą stronę. */
export function weeksToTarget(goal: PaceGoal, weightKg: number, targetKg: number | null | undefined, paceKgPerWeek: number) {
  if (!targetKg || goal === 'maintain' || paceKgPerWeek <= 0) return null;
  const diff = goal === 'cut' ? weightKg - targetKg : targetKg - weightKg;
  if (diff <= 0) return null;
  return Math.ceil(diff / paceKgPerWeek);
}

/** Tempo powyżej 1 % masy ciała tygodniowo na redukcji (lub > 0,5 %/tydz. na masie) – warto ostrzec. */
export function isAggressivePace(goal: PaceGoal, weightKg: number, paceKgPerWeek: number) {
  if (goal === 'cut') return paceKgPerWeek > weightKg * 0.01;
  if (goal === 'bulk') return paceKgPerWeek > weightKg * 0.005;
  return false;
}

const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];

export function formatTargetDate(weeks: number, from = new Date()) {
  const date = new Date(from);
  date.setDate(date.getDate() + weeks * 7);
  const sameYear = date.getFullYear() === from.getFullYear();
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${sameYear ? '' : ` ${date.getFullYear()}`}`;
}

export function formatPace(paceKgPerWeek: number) {
  return `${String(paceKgPerWeek).replace('.', ',')} kg/tydz.`;
}

/**
 * Profil z wyliczonym celem kcal z tempa – podaj wynik do calculateTargets().
 * Ręczny cel kcal (kcalTarget) ma pierwszeństwo; bez tempa profil zostaje bez zmian (stare −15 % / +10 %).
 */
export function withPace<
  T extends { goal: PaceGoal; kcalTarget?: number | null; weeklyPaceKg?: number | null },
>(profile: T, tdee: number, bmr: number): T {
  if (profile.kcalTarget || !profile.weeklyPaceKg || profile.goal === 'maintain') return profile;
  return { ...profile, kcalTarget: kcalForPace(tdee, bmr, profile.goal, profile.weeklyPaceKg).kcal };
}
