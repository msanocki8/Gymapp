import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_ANSWERS,
  answerCrumbs,
  bumpBodyValue,
  dietGoalFor,
  formatBodyValue,
  toDietProfile,
  weeklyHint,
} from '../src/lib/onboarding-answers.ts';
import {
  toOnboardingTrainingGoal,
  toStoredTrainingGoal,
} from '../src/lib/training-preferences.ts';

test('liczniki: krok, granice i brak błędów zaokrągleń', () => {
  assert.equal(bumpBodyValue('weightKg', 75, 1), 75.5);
  assert.equal(bumpBodyValue('weightKg', 0.1 + 0.2 + 74.7, 1), 75.5);
  assert.equal(bumpBodyValue('age', 90, 1), 90);
  assert.equal(bumpBodyValue('heightCm', 120, -1), 120);
});

test('formatowanie: waga z przecinkiem, wiek w pełnych latach', () => {
  assert.equal(formatBodyValue('weightKg', 75), '75,0');
  assert.equal(formatBodyValue('weightKg', 164.5), '164,5');
  assert.equal(formatBodyValue('age', 26), '26');
});

test('cel treningowy → cel diety i profil', () => {
  assert.equal(dietGoalFor('fat_loss'), 'cut');
  assert.equal(dietGoalFor('muscle'), 'bulk');
  assert.equal(dietGoalFor('strength'), 'maintain');
  assert.deepEqual(toDietProfile(DEFAULT_ANSWERS), {
    sex: 'male', age: 26, heightCm: 175, weightKg: 75, activity: 'moderate', goal: 'bulk',
  });
});

test('legacyjne cele treningowe mapują się w obie strony bez utraty wartości', () => {
  assert.equal(toOnboardingTrainingGoal('weight_loss'), 'fat_loss');
  assert.equal(toOnboardingTrainingGoal('fitness'), 'condition');
  assert.equal(toOnboardingTrainingGoal('strength'), 'strength');
  assert.equal(toOnboardingTrainingGoal(), 'muscle');
  assert.equal(toStoredTrainingGoal('fat_loss'), 'weight_loss');
  assert.equal(toStoredTrainingGoal('condition'), 'fitness');
  assert.equal(toStoredTrainingGoal('consistency'), 'consistency');
});

test('pigułki odpowiedzi tylko z minionych kroków; bez wagi po pominięciu kroku 3', () => {
  assert.deepEqual(answerCrumbs(DEFAULT_ANSWERS, 0), []);
  assert.deepEqual(answerCrumbs(DEFAULT_ANSWERS, 2).map((c) => c.label), ['Budowa mięśni', '3× · Siłownia']);
  assert.equal(answerCrumbs(DEFAULT_ANSWERS, 3).length, 3);
  assert.equal(answerCrumbs({ ...DEFAULT_ANSWERS, bodyDataProvided: false }, 3).length, 2);
  assert.equal(weeklyHint(3), 'dobry start, czas na regenerację');
});
