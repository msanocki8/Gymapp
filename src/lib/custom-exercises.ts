/**
 * Własne ćwiczenia – czyste dane i reguły (bez React Native i Supabase).
 * Testy: tests/custom-exercises.test.mjs. Zapis i rejestracja w apce: src/lib/custom-exercise-store.ts.
 */
import type { Exercise, ExerciseCategory } from '../constants/exercise-library';
import type { ExerciseMuscleAssignment, MuscleId } from './muscle-volume';

export const CUSTOM_EXERCISE_ID_PREFIX = 'custom-';
export const CUSTOM_EXERCISE_NAME_MAX = 60;

export type TrackingType = 'weight' | 'bodyweight' | 'time';
export type CustomMuscleRole = 'primary' | 'secondary';
export type MuscleRoles = Partial<Record<MuscleId, CustomMuscleRole>>;
export type BodySide = 'front' | 'back';

export type CustomExercise = {
  /** Id używane w planach i historii: `custom-<uuid z Supabase>`. */
  id: string;
  name: string;
  trackingType: TrackingType;
  primaryMuscles: MuscleId[];
  secondaryMuscles: MuscleId[];
  createdAt: string;
};

/** Wiersz tabeli public.custom_exercises. */
export type CustomExerciseRow = {
  id: string;
  user_id: string;
  name: string;
  tracking_type: string;
  primary_muscles: string[];
  secondary_muscles: string[];
  is_custom: boolean;
  created_at: string;
  updated_at: string;
};

export type MuscleOption = {
  id: MuscleId;
  /** Pełna nazwa – trafia do Exercise.primaryMuscles, pasuje do dopasowań w muscle-engagement-map.tsx. */
  name: string;
  short: string;
  group: string;
  sides: BodySide[];
};

export const MUSCLE_OPTIONS: MuscleOption[] = [
  { id: 'chest', name: 'Klatka piersiowa', short: 'Klatka', group: 'KLATKA', sides: ['front'] },
  { id: 'upperChest', name: 'Górna część klatki piersiowej', short: 'Górna klatka', group: 'KLATKA', sides: ['front'] },
  { id: 'lats', name: 'Najszersze grzbietu', short: 'Najszersze', group: 'PLECY', sides: ['back'] },
  { id: 'upperBack', name: 'Środek pleców', short: 'Środek pleców', group: 'PLECY', sides: ['back'] },
  { id: 'traps', name: 'Czworoboczne', short: 'Kaptury', group: 'PLECY', sides: ['back'] },
  { id: 'lowerBack', name: 'Prostowniki grzbietu', short: 'Prostowniki', group: 'PLECY', sides: ['back'] },
  { id: 'frontDelts', name: 'Przedni akton barków', short: 'Przedni bark', group: 'BARKI', sides: ['front'] },
  { id: 'lateralDelts', name: 'Boczny akton barków', short: 'Boczny bark', group: 'BARKI', sides: ['front', 'back'] },
  { id: 'rearDelts', name: 'Tylny akton barków', short: 'Tylny bark', group: 'BARKI', sides: ['back'] },
  { id: 'biceps', name: 'Biceps', short: 'Biceps', group: 'RAMIONA', sides: ['front'] },
  { id: 'triceps', name: 'Triceps', short: 'Triceps', group: 'RAMIONA', sides: ['back'] },
  { id: 'forearms', name: 'Przedramiona', short: 'Przedramiona', group: 'RAMIONA', sides: ['front', 'back'] },
  { id: 'quads', name: 'Czworogłowe uda', short: 'Czworogłowe', group: 'NOGI', sides: ['front'] },
  { id: 'hamstrings', name: 'Dwugłowe uda', short: 'Dwugłowe', group: 'NOGI', sides: ['back'] },
  { id: 'glutes', name: 'Pośladki', short: 'Pośladki', group: 'NOGI', sides: ['back'] },
  { id: 'adductors', name: 'Przywodziciele uda', short: 'Przywodziciele', group: 'NOGI', sides: ['front', 'back'] },
  { id: 'calves', name: 'Łydki', short: 'Łydki', group: 'NOGI', sides: ['front', 'back'] },
  { id: 'abs', name: 'Mięśnie brzucha', short: 'Brzuch', group: 'BRZUCH', sides: ['front'] },
  { id: 'obliques', name: 'Mięśnie skośne brzucha', short: 'Skośne', group: 'BRZUCH', sides: ['front'] },
];

const OPTION_BY_ID = new Map(MUSCLE_OPTIONS.map((option) => [option.id, option]));

export const MUSCLE_GROUPS: { title: string; muscles: MuscleOption[] }[] = [
  ...new Set(MUSCLE_OPTIONS.map((option) => option.group)),
].map((title) => ({ title, muscles: MUSCLE_OPTIONS.filter((option) => option.group === title) }));

const CATEGORY_BY_GROUP: Record<string, ExerciseCategory> = {
  KLATKA: 'Klatka',
  PLECY: 'Plecy',
  BARKI: 'Barki',
  NOGI: 'Nogi',
  BRZUCH: 'Core',
};

const CATEGORY_BY_MUSCLE: Partial<Record<MuscleId, ExerciseCategory>> = {
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Przedramię',
};

export const TRACKING_OPTIONS: { key: TrackingType; label: string; example: string; equipment: string }[] = [
  { key: 'weight', label: 'Ciężar', example: '25 kg × 10', equipment: 'Własne · ciężar' },
  { key: 'bodyweight', label: 'Masa ciała', example: '12 powt.', equipment: 'Własne · masa ciała' },
  { key: 'time', label: 'Na czas', example: '45 s', equipment: 'Własne · na czas' },
];

export function isMuscleId(value: unknown): value is MuscleId {
  return typeof value === 'string' && OPTION_BY_ID.has(value as MuscleId);
}

export function isTrackingType(value: unknown): value is TrackingType {
  return value === 'weight' || value === 'bodyweight' || value === 'time';
}

export function isCustomExerciseId(id: string | undefined | null): boolean {
  return typeof id === 'string' && id.startsWith(CUSTOM_EXERCISE_ID_PREFIX);
}

export function muscleName(id: MuscleId) {
  return OPTION_BY_ID.get(id)?.name ?? id;
}

export function muscleShort(id: MuscleId) {
  return OPTION_BY_ID.get(id)?.short ?? id;
}

/** Spacje z końców i wielokrotne spacje w środku – tak nazwa trafia do bazy. */
export function cleanName(name: string) {
  return name.replace(/\s+/g, ' ').trim();
}

/** Stuknięcie mięśnia „pędzlem”: ta sama rola = odznacz, inna lub brak = ustaw tę rolę. */
export function applyBrush(roles: MuscleRoles, muscleId: MuscleId, brush: CustomMuscleRole): MuscleRoles {
  const next = { ...roles };
  if (next[muscleId] === brush) delete next[muscleId];
  else next[muscleId] = brush;
  return next;
}

export function rolesToLists(roles: MuscleRoles) {
  const ordered = MUSCLE_OPTIONS.map((option) => option.id);
  return {
    primaryMuscles: ordered.filter((id) => roles[id] === 'primary'),
    secondaryMuscles: ordered.filter((id) => roles[id] === 'secondary'),
  };
}

export function countBySide(roles: MuscleRoles): Record<BodySide, number> {
  const ids = Object.keys(roles).filter(isMuscleId);
  return {
    front: ids.filter((id) => OPTION_BY_ID.get(id)?.sides.includes('front')).length,
    back: ids.filter((id) => OPTION_BY_ID.get(id)?.sides.includes('back')).length,
  };
}

export type DraftErrors = { name?: string; muscles?: string };

export function validateCustomExerciseDraft(
  draft: { name: string; roles: MuscleRoles },
  takenNames: readonly string[] = [],
): DraftErrors {
  const errors: DraftErrors = {};
  const name = cleanName(draft.name);
  if (!name) errors.name = 'Wpisz nazwę ćwiczenia';
  else if (name.length > CUSTOM_EXERCISE_NAME_MAX) errors.name = `Nazwa może mieć najwyżej ${CUSTOM_EXERCISE_NAME_MAX} znaków`;
  else if (takenNames.some((taken) => cleanName(taken).toLocaleLowerCase('pl-PL') === name.toLocaleLowerCase('pl-PL'))) {
    errors.name = 'Masz już ćwiczenie o tej nazwie';
  }
  if (!rolesToLists(draft.roles).primaryMuscles.length) errors.muscles = 'Zaznacz przynajmniej jeden mięsień główny';
  return errors;
}

/** Wiersz z Supabase → ćwiczenie w apce. Nieznane mięśnie i typy są odrzucane, a nie zgadywane. */
export function fromRow(row: CustomExerciseRow): CustomExercise | null {
  const primaryMuscles = row.primary_muscles.filter(isMuscleId);
  if (!primaryMuscles.length || !cleanName(row.name)) return null;
  return {
    id: `${CUSTOM_EXERCISE_ID_PREFIX}${row.id}`,
    name: cleanName(row.name),
    trackingType: isTrackingType(row.tracking_type) ? row.tracking_type : 'weight',
    primaryMuscles,
    secondaryMuscles: row.secondary_muscles.filter(isMuscleId).filter((id) => !primaryMuscles.includes(id)),
    createdAt: row.created_at,
  };
}

/** Ćwiczenie w formacie biblioteki (lista, szczegóły, mapa w szczegółach ćwiczenia). */
export function toLibraryExercise(custom: CustomExercise): Exercise {
  const firstMuscle = custom.primaryMuscles[0];
  const firstGroup = OPTION_BY_ID.get(firstMuscle)?.group ?? 'KLATKA';
  const tracking = TRACKING_OPTIONS.find((option) => option.key === custom.trackingType) ?? TRACKING_OPTIONS[0];
  return {
    id: custom.id,
    name: custom.name,
    category: CATEGORY_BY_MUSCLE[firstMuscle] ?? CATEGORY_BY_GROUP[firstGroup] ?? 'Klatka',
    equipment: tracking.equipment,
    level: 'Własne',
    image: '',
    description: `Twoje ćwiczenie. Główne: ${custom.primaryMuscles.map(muscleName).join(', ')}`
      + (custom.secondaryMuscles.length ? `; pomocnicze: ${custom.secondaryMuscles.map(muscleName).join(', ')}.` : '.'),
    steps: [],
    primaryMuscles: custom.primaryMuscles.map(muscleName),
    secondaryMuscles: custom.secondaryMuscles.map(muscleName),
  };
}

/** Wkład w mapę mięśni – ten sam format co exerciseMuscleMappings (główny = 1 seria, pomocniczy = ½). */
export function toMuscleAssignments(custom: CustomExercise): ExerciseMuscleAssignment[] {
  return [
    ...custom.primaryMuscles.map((muscleId) => ({ muscleId, role: 'primary' as const })),
    ...custom.secondaryMuscles.map((muscleId) => ({ muscleId, role: 'secondary' as const })),
  ];
}

export type TrackingLabels = {
  /** null = kolumny ciężaru nie pokazujemy (ćwiczenie na czas). */
  weight: string | null;
  reps: string;
  weightKeypad: string;
  repsKeypad: string;
};

/** Podpisy kolumn serii. Dane zostają w polach weight/reps, więc zapis i historia się nie zmieniają. */
export function trackingLabels(type: TrackingType | undefined): TrackingLabels {
  if (type === 'time') return { weight: null, reps: 'SEK.', weightKeypad: 'CIĘŻAR (KG)', repsKeypad: 'CZAS (SEKUNDY)' };
  if (type === 'bodyweight') return { weight: '+KG', reps: 'POWT.', weightKeypad: 'DOCIĄŻENIE (KG)', repsKeypad: 'POWTÓRZENIA' };
  return { weight: 'KG', reps: 'POWT.', weightKeypad: 'CIĘŻAR (KG)', repsKeypad: 'POWTÓRZENIA' };
}
