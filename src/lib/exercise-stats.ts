/**
 * Rekordy i historia jednego ćwiczenia z zapisanych treningów (karta „i” w bibliotece ćwiczeń).
 * Czyste funkcje – testy: tests/exercise-stats.test.mjs.
 */

type SetLike = { weight: string; reps: string };
type PerformanceLike = { name: string; exerciseId?: string; sets: readonly SetLike[] };
type SessionLike = {
  id: string;
  name: string;
  completedAt: number;
  exercisePerformance?: readonly PerformanceLike[];
};
type ExerciseRef = { id: string; name: string };

export type SetRecord = { weight: number; reps: number; completedAt: number };

export type ExerciseRecords = {
  heaviest: SetRecord | null;
  /** Szacowany ciężar na 1 powtórzenie (wzór Epleya), tylko z serii do 12 powtórzeń. */
  oneRepMax: { kg: number; from: SetRecord } | null;
  mostReps: SetRecord | null;
  bestVolume: { kg: number; completedAt: number } | null;
};

export type ExerciseHistoryEntry = {
  sessionId: string;
  sessionName: string;
  completedAt: number;
  sets: { weight: number | null; reps: number | null }[];
};

export function parseNumber(value: string | undefined): number | null {
  if (!value) return null;
  const match = value.replace(',', '.').match(/^\s*(\d+(?:\.\d+)?)\s*$/);
  if (!match) return null;
  const number = Number(match[1]);
  return Number.isFinite(number) ? number : null;
}

function matches(performance: PerformanceLike, exercise: ExerciseRef) {
  return performance.exerciseId ? performance.exerciseId === exercise.id : performance.name === exercise.name;
}

function performancesOf(sessions: readonly SessionLike[], exercise: ExerciseRef) {
  return sessions.flatMap((session) => (session.exercisePerformance ?? [])
    .filter((performance) => matches(performance, exercise))
    .map((performance) => ({ session, performance })));
}

export function estimateOneRepMax(weight: number, reps: number) {
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export function getExerciseRecords(sessions: readonly SessionLike[], exercise: ExerciseRef): ExerciseRecords {
  const records: ExerciseRecords = { heaviest: null, oneRepMax: null, mostReps: null, bestVolume: null };

  let bestVolume = 0;
  for (const { session, performance } of performancesOf(sessions, exercise)) {
    let volume = 0;
    for (const set of performance.sets) {
      const weight = parseNumber(set.weight);
      const reps = parseNumber(set.reps);
      if (reps === null || reps <= 0) continue;
      const record = { weight: weight ?? 0, reps, completedAt: session.completedAt };

      if (weight !== null && weight > 0) {
        volume += weight * reps;
        const heaviest = records.heaviest;
        if (!heaviest || weight > heaviest.weight || (weight === heaviest.weight && reps > heaviest.reps)) {
          records.heaviest = record;
        }
        if (reps <= 12) {
          const kg = estimateOneRepMax(weight, reps);
          if (!records.oneRepMax || kg > records.oneRepMax.kg) records.oneRepMax = { kg, from: record };
        }
      }
      const mostReps = records.mostReps;
      if (!mostReps || reps > mostReps.reps || (reps === mostReps.reps && record.weight > mostReps.weight)) {
        records.mostReps = record;
      }
    }
    if (volume > bestVolume) {
      bestVolume = volume;
      records.bestVolume = { kg: Math.round(volume), completedAt: session.completedAt };
    }
  }

  return records;
}

export function getExerciseHistory(
  sessions: readonly SessionLike[],
  exercise: ExerciseRef,
  limit = 6,
): ExerciseHistoryEntry[] {
  return performancesOf(sessions, exercise)
    .map(({ session, performance }) => ({
      sessionId: session.id,
      sessionName: session.name,
      completedAt: session.completedAt,
      sets: performance.sets
        .map((set) => ({ weight: parseNumber(set.weight), reps: parseNumber(set.reps) }))
        .filter((set) => set.reps !== null && set.reps > 0),
    }))
    .filter((entry) => entry.sets.length > 0)
    .sort((a, b) => b.completedAt - a.completedAt)
    .slice(0, limit);
}

/** „22.5” → „22,5”. */
export function formatKg(value: number) {
  return String(Math.round(value * 10) / 10).replace('.', ',');
}

/** Krótki zapis serii do historii: „50×5, 20×10, 20×10” (bez ciężaru: „×12”). */
export function formatSets(sets: ExerciseHistoryEntry['sets'], max = 4) {
  const parts = sets.slice(0, max).map((set) => `${set.weight ? formatKg(set.weight) : ''}×${set.reps}`);
  return parts.join(', ') + (sets.length > max ? ` +${sets.length - max}` : '');
}
