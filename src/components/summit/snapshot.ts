import { exerciseLibrary } from '@/constants/exercise-library';
import type { WorkoutPlan, WorkoutSession } from '@/hooks/use-gym-app';
import { MEALS } from '@/lib/nutrition';
import { dayKey, groupByDay, startOfWeek } from '@/lib/training-calendar';
import type { DietEntry } from '@/services/diet-repository';

const formatDate = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long' });
const shortDate = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });
const parseValue = (value: string) => {
  const number = Number(value.replace(',', '.'));
  return Number.isFinite(number) ? number : 0;
};

type LoggedSet = { weight: number; reps: number; name: string; sessionId: string; date: string };
const exceeds = (candidate: LoggedSet, current?: LoggedSet) =>
  !current || candidate.weight > current.weight || (candidate.weight === current.weight && candidate.reps > current.reps);


function describePlan(plan: WorkoutPlan, best: LoggedSet | null) {
  const groups = new Map<string, number>();
  for (const name of plan.exercises) {
    const config = plan.exerciseConfigs?.find((item) => item.name === name);
    const exercise = exerciseLibrary.find((item) => item.id === config?.exerciseId || item.name === name);
    const group = exercise?.category ?? 'Inne';
    groups.set(group, (groups.get(group) ?? 0) + (config?.sets.length || 3));
  }
  return {
    id: plan.id,
    name: plan.name,
    best,
    count: plan.exercises.length,
    duration: plan.duration,
    sets: Array.from(groups.values()).reduce((sum, count) => sum + count, 0),
    groups: Array.from(groups.keys()),
    counts: Array.from(groups.values()),
  };
}

function summarize(session: WorkoutSession) {
  const performance = session.exercisePerformance ?? [];
  const sets = performance.flatMap((exercise) => exercise.sets);
  const groups = new Map<string, number>();
  for (const exercise of performance) {
    const category = exerciseLibrary.find((item) => item.id === exercise.exerciseId || item.name === exercise.name)?.category ?? 'Inne';
    groups.set(category, (groups.get(category) ?? 0) + exercise.sets.length);
  }
  return {
    id: session.id,
    name: session.name,
    date: shortDate.format(session.completedAt),
    duration: session.duration,
    exerciseCount: performance.filter((exercise) => exercise.sets.length > 0).length,
    sets: sets.length,
    groups: [...groups].filter(([, count]) => count > 0),
    volume: Math.round(sets.reduce((sum, set) => sum + parseValue(set.weight) * parseValue(set.reps), 0)),
  };
}

export function summitSnapshot({
  now, plans, sessions, entries, targets, goal, top, bottom,
}: {
  now: Date;
  plans: WorkoutPlan[];
  sessions: WorkoutSession[];
  entries: DietEntry[];
  targets: number[] | null;
  goal: number;
  top: number;
  bottom: number;
}) {
  const today = dayKey(now);
  const monday = startOfWeek(now);
  monday.setDate(monday.getDate() - 49);
  const ordered = [...sessions].sort((a, b) => a.completedAt - b.completedAt);
  const byDay = groupByDay(ordered);
  const series = new Map<string, LoggedSet[]>();
  const bestByPlan = new Map<string, LoggedSet>();
  for (const session of ordered) {
    const peaks = new Map<string, LoggedSet>();
    const date = shortDate.format(session.completedAt);
    for (const exercise of session.exercisePerformance ?? []) {
      const exerciseKey = exercise.exerciseId ?? exercise.name;
      for (const set of exercise.sets) {
        const weight = parseValue(set.weight);
        const reps = parseValue(set.reps);
        if (weight <= 0 || reps <= 0) continue;
        const candidate = { weight, reps, sessionId: session.id, name: exercise.name, date };
        if (exceeds(candidate, peaks.get(exerciseKey))) peaks.set(exerciseKey, candidate);
        // Existing session records store the plan name, including for previously saved workouts.
        if (exceeds(candidate, bestByPlan.get(session.name))) bestByPlan.set(session.name, candidate);
      }
    }
    for (const [key, peak] of peaks) {
      const seriesForExercise = series.get(key) ?? [];
      seriesForExercise.push(peak);
      series.set(key, seriesForExercise);
    }
  }
  const days = Array.from({ length: 56 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const key = dayKey(date);
    const matches = byDay.get(key) ?? [];
    const detail = matches.length ? summarize(matches[matches.length - 1]) : null;
    const kg = detail?.volume ?? 0;
    return {
      key,
      label: formatDate.format(date),
      today: key === today,
      done: matches.length > 0,
      training: matches.length > 0,
      name: detail?.name ?? '',
      count: matches.length,
      sets: detail?.sets ?? 0,
      mins: detail?.duration ?? 0,
      kg,
      shade: kg >= 7000 ? 3 : kg >= 6000 ? 2 : matches.length ? 1 : 0,
    };
  });
  const last = ordered.at(-1);
  return {
    date: formatDate.format(now),
    weekday: now.toLocaleDateString('pl-PL', { weekday: 'long' }).replace(/^./, (letter) => letter.toLocaleUpperCase('pl-PL')),
    week: days.slice(-7),
    activity: days,
    done: days.slice(-7).reduce((sum, day) => sum + day.count, 0),
    goal,
    top,
    bottom,
    plans: plans.map((plan) => describePlan(plan, bestByPlan.get(plan.name) ?? null)),
    lifts: Array.from(series, ([key, record]) => {
      const best = record.reduce((top, candidate) => exceeds(candidate, top) ? candidate : top);
      const points = record.slice(-7);
      return { key, name: record[record.length - 1].name, values: points.map((set) => set.weight),
        sessions: points, reps: points[points.length - 1].reps, best };
    }),
    last: last ? summarize(last) : null,
    volumes: ordered.slice(-7).map((session) => summarize(session).volume),
    meals: entries.map((entry) => {
      const meal = MEALS.find((item) => item.key === entry.meal);
      const icon = entry.meal === 'breakfast' ? 'sun' : entry.meal === 'dinner' ? 'moon' : 'bowl';
      return [meal?.label ?? 'Posiłek', entry.name, Math.round(entry.kcal), Math.round(entry.protein),
        Math.round(entry.fat), Math.round(entry.carbs), icon];
    }),
    targets,
  };
}

export type SummitSnapshot = ReturnType<typeof summitSnapshot>;
