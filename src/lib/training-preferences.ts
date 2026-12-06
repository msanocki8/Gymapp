import type { TrainingGoal } from './onboarding-answers';

export const TRAINING_GOALS = {
  muscle: 'Budowa mięśni',
  weight_loss: 'Redukcja wagi',
  strength: 'Większa siła',
  fitness: 'Lepsza kondycja',
  consistency: 'Regularne treningi',
};

export const TRAINING_LEVELS = {
  beginner: 'Początkujący',
  intermediate: 'Średniozaawansowany',
  advanced: 'Zaawansowany',
};

export const TRAINING_LOCATIONS = {
  gym: 'Siłownia',
  home: 'Dom',
  both: 'Dom i siłownia',
};

export type TrainingPreferences = {
  goal: keyof typeof TRAINING_GOALS;
  level: keyof typeof TRAINING_LEVELS;
  location: keyof typeof TRAINING_LOCATIONS;
};

export function toOnboardingTrainingGoal(goal?: TrainingPreferences['goal']): TrainingGoal {
  if (goal === 'weight_loss') return 'fat_loss';
  if (goal === 'fitness') return 'condition';
  return goal ?? 'muscle';
}

export function toStoredTrainingGoal(goal: TrainingGoal): TrainingPreferences['goal'] {
  if (goal === 'fat_loss') return 'weight_loss';
  if (goal === 'condition') return 'fitness';
  return goal;
}

export function readTrainingPreferences(value: unknown): Partial<TrainingPreferences> {
  if (typeof value !== 'object' || value === null) return {};
  const { goal, level, location } = value as Record<string, unknown>;

  return {
    goal: isOption(TRAINING_GOALS, goal) ? goal : undefined,
    level: isOption(TRAINING_LEVELS, level) ? level : undefined,
    location: isOption(TRAINING_LOCATIONS, location) ? location : undefined,
  };
}

function isOption<T extends Record<string, string>>(options: T, value: unknown): value is keyof T {
  return typeof value === 'string' && Object.hasOwn(options, value);
}
