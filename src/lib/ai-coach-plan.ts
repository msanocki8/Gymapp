export type AiCoachWorkoutPlan = {
  name: string;
  focus: string;
  duration: number;
  exercises: {
    name: string;
    sets: { reps: string; targetRir: number }[];
  }[];
};

export type AiCoachReply = {
  reply: string;
  workoutPlan?: AiCoachWorkoutPlan;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseAiCoachWorkoutPlan(value: unknown): AiCoachWorkoutPlan | null {
  if (
    !isRecord(value)
    || typeof value.name !== 'string'
    || !value.name.trim()
    || value.name.trim().length > 48
    || typeof value.focus !== 'string'
    || !value.focus.trim()
    || value.focus.trim().length > 64
    || typeof value.duration !== 'number'
    || !Number.isInteger(value.duration)
    || value.duration < 1
    || value.duration > 240
    || !Array.isArray(value.exercises)
    || value.exercises.length < 1
    || value.exercises.length > 12
  ) {
    return null;
  }

  const exerciseNames = new Set<string>();
  const exercises: AiCoachWorkoutPlan['exercises'] = [];
  for (const exercise of value.exercises) {
    if (
      !isRecord(exercise)
      || typeof exercise.name !== 'string'
      || !exercise.name.trim()
      || exercise.name.trim().length > 120
      || !Array.isArray(exercise.sets)
      || exercise.sets.length < 1
      || exercise.sets.length > 6
    ) {
      return null;
    }

    const name = exercise.name.trim();
    const normalizedName = name.toLowerCase();
    if (exerciseNames.has(normalizedName)) return null;
    exerciseNames.add(normalizedName);

    const sets: AiCoachWorkoutPlan['exercises'][number]['sets'] = [];
    for (const set of exercise.sets) {
      if (
        !isRecord(set)
        || typeof set.reps !== 'string'
        || !set.reps.trim()
        || set.reps.trim().length > 32
        || typeof set.targetRir !== 'number'
        || !Number.isInteger(set.targetRir)
        || set.targetRir < 0
        || set.targetRir > 5
      ) {
        return null;
      }
      sets.push({ reps: set.reps.trim(), targetRir: set.targetRir });
    }

    exercises.push({ name, sets });
  }

  return {
    name: value.name.trim(),
    focus: value.focus.trim(),
    duration: value.duration,
    exercises,
  };
}

export function parseAiCoachModelResponse(value: unknown): AiCoachReply | null {
  if (
    !isRecord(value)
    || typeof value.reply !== 'string'
    || !value.reply.trim()
    || !isRecord(value.workoutPlan)
    || typeof value.workoutPlan.shouldOffer !== 'boolean'
    || !isRecord(value.workoutPlan.plan)
  ) {
    return null;
  }

  const reply = value.reply.trim();
  if (!value.workoutPlan.shouldOffer) return { reply };

  const workoutPlan = parseAiCoachWorkoutPlan(value.workoutPlan.plan);
  if (!workoutPlan) return null;

  const savePrompt = 'Czy chcesz dodać ten plan do swoich treningów?';
  return {
    reply: /czy chcesz dodać ten plan do swoich treningów\?/i.test(reply)
      ? reply
      : `${reply}\n\n${savePrompt}`,
    workoutPlan,
  };
}
