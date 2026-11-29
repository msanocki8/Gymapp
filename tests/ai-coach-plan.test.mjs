import test from 'node:test';
import assert from 'node:assert/strict';

import { parseAiCoachModelResponse, parseAiCoachWorkoutPlan } from '../src/lib/ai-coach-plan.ts';

const plan = {
  name: 'Push A',
  focus: 'Klatka i triceps',
  duration: 55,
  exercises: [
    {
      name: 'Wyciskanie sztangi',
      sets: [
        { reps: '6–8', targetRir: 2 },
        { reps: '8–10', targetRir: 1 },
      ],
    },
  ],
};

test('parses a bounded workout plan with per-set rep ranges and RIR', () => {
  assert.deepEqual(parseAiCoachWorkoutPlan(plan), plan);
});

test('rejects workout plans that cannot be saved safely', () => {
  assert.equal(parseAiCoachWorkoutPlan({ ...plan, name: 'x'.repeat(49) }), null);
  assert.equal(parseAiCoachWorkoutPlan({
    ...plan,
    exercises: [{ ...plan.exercises[0], sets: [{ reps: '8–10', targetRir: 6 }] }],
  }), null);
  assert.equal(parseAiCoachWorkoutPlan({
    ...plan,
    exercises: [{ ...plan.exercises[0], sets: [] }],
  }), null);
});

test('includes the save prompt when the model proposes a workout plan', () => {
  const response = parseAiCoachModelResponse({
    reply: 'Przygotowałem plan Push A.',
    workoutPlan: { shouldOffer: true, plan },
  });

  assert.deepEqual(response, {
    reply: 'Przygotowałem plan Push A.\n\nCzy chcesz dodać ten plan do swoich treningów?',
    workoutPlan: plan,
  });
});

test('does not offer a card for ordinary coach replies', () => {
  assert.deepEqual(parseAiCoachModelResponse({
    reply: 'Zwiększaj ciężar stopniowo.',
    workoutPlan: {
      shouldOffer: false,
      plan: { name: '', focus: '', duration: 0, exercises: [] },
    },
  }), { reply: 'Zwiększaj ciężar stopniowo.' });
});

test('rejects malformed structured model responses', () => {
  assert.equal(parseAiCoachModelResponse({
    reply: 'Oto plan.',
    workoutPlan: { shouldOffer: true, plan: { ...plan, exercises: [] } },
  }), null);
});
