// Pure helpers for the account (profile) screen – no React, easy to test.

type StatSet = { weight?: string; reps?: string };
type StatExercise = { sets?: readonly StatSet[] };
export type ProfileSession = {
  completedAt: number;
  exercisePerformance?: readonly StatExercise[];
};

export type ProfileWeekDay = { label: string; done: boolean; today: boolean };

export type ProfileStats = {
  streak: number;
  totalWorkouts: number;
  liftedKg: number;
  firstWorkoutAt: number | null;
  weekDays: ProfileWeekDay[];
  doneThisWeek: number;
  /** Kilograms lifted per week, oldest first; the last entry is the current week. */
  weeklyVolumes: number[];
  /** Change of the current week vs. the average of the previous weeks, in %, or null. */
  volumeChangePct: number | null;
};

const DAY_LABELS = ['P', 'W', 'Ś', 'C', 'P', 'S', 'N'] as const;
const MONTHS_GENITIVE = [
  'stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
  'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia',
] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date) {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

function startOfWeek(date: Date) {
  const day = startOfDay(date);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return day;
}

function dayKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/** "52,5" → 52.5; empty or invalid → 0. */
export function parseNumber(value: string | undefined) {
  if (!value) return 0;
  const parsed = Number.parseFloat(value.replace(',', '.').trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function sessionVolumeKg(session: ProfileSession) {
  let total = 0;
  for (const exercise of session.exercisePerformance ?? []) {
    for (const set of exercise.sets ?? []) {
      total += parseNumber(set.weight) * parseNumber(set.reps);
    }
  }
  return total;
}

function countStreak(trained: Set<string>, now: Date) {
  let cursor = startOfDay(now);
  if (!trained.has(dayKey(cursor))) cursor = new Date(cursor.getTime() - DAY_MS);
  let streak = 0;
  while (trained.has(dayKey(cursor))) {
    streak += 1;
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
  }
  return streak;
}

export function getProfileStats(
  sessions: readonly ProfileSession[],
  now = new Date(),
  weeks = 7,
): ProfileStats {
  const valid = sessions.filter((session) => Number.isFinite(session.completedAt));
  const trained = new Set(valid.map((session) => dayKey(new Date(session.completedAt))));

  const monday = startOfWeek(now);
  const todayKey = dayKey(now);
  const weekDays = DAY_LABELS.map((label, index) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index);
    return { label, done: trained.has(dayKey(date)), today: dayKey(date) === todayKey };
  });

  const nextMonday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
  const doneThisWeek = valid.filter((session) =>
    session.completedAt >= monday.getTime() && session.completedAt < nextMonday.getTime()).length;

  const weeklyVolumes = Array.from({ length: weeks }, () => 0);
  const firstWeek = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7 * (weeks - 1));
  let liftedKg = 0;
  for (const session of valid) {
    const volume = sessionVolumeKg(session);
    liftedKg += volume;
    if (session.completedAt < firstWeek.getTime() || session.completedAt >= nextMonday.getTime()) continue;
    const index = Math.floor((startOfWeek(new Date(session.completedAt)).getTime() - firstWeek.getTime()) / (7 * DAY_MS) + 0.5);
    if (index >= 0 && index < weeks) weeklyVolumes[index] += volume;
  }

  const previous = weeklyVolumes.slice(0, -1).filter((volume) => volume > 0);
  const average = previous.length ? previous.reduce((sum, volume) => sum + volume, 0) / previous.length : 0;
  const current = weeklyVolumes[weeks - 1];
  const volumeChangePct = average > 0 && current > 0 ? Math.round(((current - average) / average) * 100) : null;

  return {
    streak: countStreak(trained, now),
    totalWorkouts: valid.length,
    liftedKg,
    firstWorkoutAt: valid.length ? Math.min(...valid.map((session) => session.completedAt)) : null,
    weekDays,
    doneThisWeek,
    weeklyVolumes,
    volumeChangePct,
  };
}

/** 18 400 kg → "18,4 t", 850 kg → "850 kg". */
export function formatLifted(kg: number) {
  if (kg >= 1000) {
    const tons = kg / 1000;
    return `${tons.toLocaleString('pl-PL', { maximumFractionDigits: tons >= 100 ? 0 : 1 })} t`;
  }
  return `${Math.round(kg).toLocaleString('pl-PL')} kg`;
}

/** "Trenuje od września 2026" or a welcome line before the first workout. */
export function formatTrainingSince(firstWorkoutAt: number | null) {
  if (firstWorkoutAt === null) return 'Pierwszy trening przed Tobą';
  const date = new Date(firstWorkoutAt);
  return `Trenuje od ${MONTHS_GENITIVE[date.getMonth()]} ${date.getFullYear()}`;
}

export function workoutsLabel(count: number) {
  if (count === 1) return 'trening';
  const lastTwo = count % 100;
  const last = count % 10;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'treningi' : 'treningów';
}
