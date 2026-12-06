/**
 * Czyste dane i obliczenia konfiguracji startowej (bez React Native) – testy w tests/onboarding-answers.test.mjs.
 * Ekran: src/components/onboarding/onboarding-flow.tsx.
 */
import type { ActivityLevel, DietGoal, DietProfileInput, Sex } from './nutrition';

export type TrainingGoal = 'muscle' | 'fat_loss' | 'strength' | 'condition' | 'consistency';
export type Experience = 'beginner' | 'intermediate' | 'advanced';
export type TrainingPlace = 'gym' | 'home' | 'both';

export type OnboardingAnswers = {
  goal: TrainingGoal;
  experience: Experience;
  place: TrainingPlace;
  workoutsPerWeek: number;
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
  /** false, gdy osoba pominęła krok 3 – wtedy nie zapisujemy profilu diety. */
  bodyDataProvided: boolean;
};

export const ONBOARDING_STEPS = 4;

export const DEFAULT_ANSWERS: OnboardingAnswers = {
  goal: 'muscle',
  experience: 'intermediate',
  place: 'gym',
  workoutsPerWeek: 3,
  sex: 'male',
  age: 26,
  heightCm: 175,
  weightKg: 75,
  activity: 'moderate',
  bodyDataProvided: true,
};

export const GOAL_OPTIONS: { key: TrainingGoal; label: string; caption: string }[] = [
  { key: 'muscle', label: 'Budowa mięśni', caption: 'więcej masy' },
  { key: 'fat_loss', label: 'Redukcja wagi', caption: 'mniej tłuszczu' },
  { key: 'strength', label: 'Większa siła', caption: 'cięższe serie' },
  { key: 'condition', label: 'Lepsza kondycja', caption: 'dłużej, szybciej' },
  { key: 'consistency', label: 'Regularne treningi', caption: 'po prostu ćwiczyć co tydzień' },
];

export const EXPERIENCE_OPTIONS: { key: Experience; label: string }[] = [
  { key: 'beginner', label: 'Początkujący' },
  { key: 'intermediate', label: 'Średni' },
  { key: 'advanced', label: 'Zaawansow.' },
];

export const PLACE_OPTIONS: { key: TrainingPlace; label: string }[] = [
  { key: 'gym', label: 'Siłownia' },
  { key: 'home', label: 'Dom' },
  { key: 'both', label: 'Oba' },
];

export const ACTIVITY_OPTIONS: { key: ActivityLevel; label: string; caption: string; factor: number; bars: number }[] = [
  { key: 'sedentary', label: 'Siedzący tryb', caption: 'praca przy biurku, bez treningów', factor: 1.2, bars: 1 },
  { key: 'light', label: 'Lekka', caption: '1–2 treningi w tygodniu', factor: 1.375, bars: 2 },
  { key: 'moderate', label: 'Średnia', caption: '3–4 treningi w tygodniu', factor: 1.55, bars: 3 },
  { key: 'active', label: 'Duża', caption: '5–6 treningów w tygodniu', factor: 1.725, bars: 4 },
  { key: 'very_active', label: 'Bardzo duża', caption: 'praca fizyczna + treningi', factor: 1.9, bars: 5 },
];

export const BODY_LIMITS = {
  age: { min: 13, max: 90, step: 1 },
  heightCm: { min: 120, max: 230, step: 1 },
  weightKg: { min: 30, max: 250, step: 0.5 },
} as const;

export type BodyField = keyof typeof BODY_LIMITS;

/** −/+ przy liczniku: krok pola, granice, jedno miejsce po przecinku. */
export function bumpBodyValue(field: BodyField, value: number, direction: 1 | -1) {
  const { min, max, step } = BODY_LIMITS[field];
  const next = Math.round((value + direction * step) * 10) / 10;
  return Math.min(max, Math.max(min, next));
}

/** 75 → „75,0”, 26 → „26”. */
export function formatBodyValue(field: BodyField, value: number) {
  return field === 'weightKg' ? value.toFixed(1).replace('.', ',') : String(Math.round(value));
}

export function weeklyHint(workoutsPerWeek: number) {
  if (workoutsPerWeek <= 2) return 'na początek wystarczy';
  if (workoutsPerWeek <= 4) return 'dobry start, czas na regenerację';
  if (workoutsPerWeek === 5) return 'dużo – pilnuj snu';
  return 'bardzo dużo – dla zaawansowanych';
}

export function goalLabel(goal: TrainingGoal) {
  return GOAL_OPTIONS.find((option) => option.key === goal)?.label ?? '';
}

export function placeLabel(place: TrainingPlace) {
  return place === 'both' ? 'Dom i siłownia' : PLACE_OPTIONS.find((option) => option.key === place)?.label ?? '';
}

/** Cel treningowy → cel diety: redukcja = cut, budowa mięśni = bulk, reszta = utrzymanie. */
export function dietGoalFor(goal: TrainingGoal): DietGoal {
  if (goal === 'fat_loss') return 'cut';
  if (goal === 'muscle') return 'bulk';
  return 'maintain';
}

export function toDietProfile(answers: OnboardingAnswers): DietProfileInput {
  return {
    sex: answers.sex,
    age: Math.round(answers.age),
    heightCm: Math.round(answers.heightCm),
    weightKg: answers.weightKg,
    activity: answers.activity,
    goal: dietGoalFor(answers.goal),
  };
}

export type AnswerCrumb = { label: string; step: number };

/** Pigułki odpowiedzi pod paskiem postępu (wariant B) – tylko z kroków, które już minęły. */
export function answerCrumbs(answers: OnboardingAnswers, currentStep: number): AnswerCrumb[] {
  const crumbs: AnswerCrumb[] = [
    { label: goalLabel(answers.goal), step: 0 },
    { label: `${answers.workoutsPerWeek}× · ${placeLabel(answers.place)}`, step: 1 },
  ];
  if (answers.bodyDataProvided) {
    crumbs.push({ label: `${formatBodyValue('weightKg', answers.weightKg)} kg`, step: 2 });
  }
  return crumbs.filter((crumb) => crumb.step < currentStep);
}
