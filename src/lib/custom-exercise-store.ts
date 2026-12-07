/**
 * Własne ćwiczenia: odczyt i zapis w Supabase (tabela public.custom_exercises) oraz rejestracja w apce.
 *
 * Rejestracja = własne ćwiczenia trafiają do `exerciseLibrary` i do `exerciseMuscleMappings`.
 * Dzięki temu wszystko, co już szuka ćwiczeń po id/nazwie (trening, historia, mapa mięśni,
 * paski mięśni planów, kontekst AI), widzi je bez dodatkowych zmian.
 */
import { useEffect, useSyncExternalStore } from 'react';

import { exerciseLibrary } from '@/constants/exercise-library';
import type { Exercise } from '@/constants/exercise-library';
import {
  cleanName,
  fromRow,
  isCustomExerciseId,
  rolesToLists,
  toLibraryExercise,
  toMuscleAssignments,
  trackingLabels,
} from '@/lib/custom-exercises';
import type { CustomExercise, MuscleRoles, TrackingType } from '@/lib/custom-exercises';
import { exerciseMuscleMappings } from '@/lib/muscle-volume';
import type { ExerciseMuscleAssignment } from '@/lib/muscle-volume';
import { requireSupabase } from '@/lib/supabase';

type StoreState = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  items: CustomExercise[];
  error: string | null;
  userId: string | null;
};

let state: StoreState = { status: 'idle', items: [], error: null, userId: null };
let accountVersion = 0;
const listeners = new Set<() => void>();

function setState(next: Partial<StoreState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Podmienia własne ćwiczenia w bibliotece i w mapowaniu mięśni (stare usuwa, nowe dodaje). */
function register(items: CustomExercise[]) {
  for (let index = exerciseLibrary.length - 1; index >= 0; index -= 1) {
    if (isCustomExerciseId(exerciseLibrary[index].id)) exerciseLibrary.splice(index, 1);
  }
  exerciseLibrary.push(...items.map(toLibraryExercise));

  const mappings = exerciseMuscleMappings as Record<string, ExerciseMuscleAssignment[]>;
  for (const key of Object.keys(mappings)) {
    if (isCustomExerciseId(key)) delete mappings[key];
  }
  for (const item of items) mappings[item.id] = toMuscleAssignments(item);
}

function errorMessage(error: unknown) {
  if (error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === '23505') {
    return 'Masz już ćwiczenie o tej nazwie.';
  }
  if (error && typeof error === 'object' && 'message' in error) return String((error as { message: unknown }).message);
  return 'Nie udało się połączyć z serwerem.';
}

export async function loadCustomExercises(userId: string) {
  if (state.userId !== userId) clearCustomExercises();
  const version = accountVersion;
  setState({ status: 'loading', error: null, userId });
  try {
    const { data, error } = await requireSupabase()
      .from('custom_exercises')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    if (accountVersion !== version) return;
    const fetched = (data ?? [])
      .map(fromRow)
      .filter((item): item is CustomExercise => item !== null);
    const fetchedIds = new Set(fetched.map((item) => item.id));
    const items = [...state.items.filter((item) => !fetchedIds.has(item.id)), ...fetched];
    register(items);
    setState({ status: 'ready', items });
  } catch (error) {
    if (accountVersion === version) setState({ status: 'error', error: errorMessage(error) });
  }
}

export function clearCustomExercises() {
  accountVersion += 1;
  register([]);
  setState({ status: 'idle', items: [], error: null, userId: null });
}

/** Zapis nowego ćwiczenia. Zwraca je od razu w formacie biblioteki, gotowe do dodania do treningu. */
export async function createCustomExercise(draft: {
  name: string;
  roles: MuscleRoles;
  trackingType: TrackingType;
}): Promise<{ exercise: Exercise } | { error: string }> {
  const { userId } = state;
  const version = accountVersion;
  if (!userId) return { error: 'Zaloguj się, aby zapisać ćwiczenie.' };
  const { primaryMuscles, secondaryMuscles } = rolesToLists(draft.roles);
  try {
    const { data, error } = await requireSupabase()
      .from('custom_exercises')
      .insert({
        user_id: userId,
        name: cleanName(draft.name),
        tracking_type: draft.trackingType,
        primary_muscles: primaryMuscles,
        secondary_muscles: secondaryMuscles,
        is_custom: true,
      })
      .select('*')
      .single();
    if (error) throw error;
    if (accountVersion !== version) return { error: 'Konto zmieniło się podczas zapisu.' };
    const created = fromRow(data);
    if (!created) return { error: 'Serwer zwrócił niepełne ćwiczenie.' };
    const items = [created, ...state.items.filter((item) => item.id !== created.id)];
    register(items);
    setState({ items, status: 'ready' });
    return { exercise: toLibraryExercise(created) };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export function useCustomExercises() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

/** Wołane raz w _layout.tsx: ładuje własne ćwiczenia po zalogowaniu i czyści je po wylogowaniu. */
export function useCustomExercisesSync(userId: string | null | undefined) {
  useEffect(() => {
    if (userId) void loadCustomExercises(userId);
    else clearCustomExercises();
  }, [userId]);
}

export function getCustomExercise(exerciseId: string | undefined) {
  return exerciseId ? state.items.find((item) => item.id === exerciseId) : undefined;
}

/** Podpisy kolumn serii dla ćwiczenia (biblioteka = zawsze KG / POWT.). */
export function trackingLabelsFor(exerciseId: string | undefined) {
  return trackingLabels(getCustomExercise(exerciseId)?.trackingType);
}
