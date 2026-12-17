import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyBrush,
  countBySide,
  fromRow,
  isCustomExerciseId,
  rolesToLists,
  toLibraryExercise,
  toMuscleAssignments,
  trackingLabels,
  validateCustomExerciseDraft,
} from '../src/lib/custom-exercises.ts';

const row = {
  id: '5f0c1c9e-1111-4222-8333-944444444444',
  user_id: 'u1',
  name: '  Wyciskanie   hantli z rotacją ',
  tracking_type: 'weight',
  primary_muscles: ['chest'],
  secondary_muscles: ['triceps', 'frontDelts', 'chest', 'nieznany'],
  is_custom: true,
  created_at: '2026-12-07T10:00:00Z',
  updated_at: '2026-12-07T10:00:00Z',
};

test('pędzel: ta sama rola odznacza, inna podmienia', () => {
  let roles = applyBrush({}, 'chest', 'primary');
  assert.deepEqual(roles, { chest: 'primary' });
  roles = applyBrush(roles, 'chest', 'secondary');
  assert.deepEqual(roles, { chest: 'secondary' });
  roles = applyBrush(roles, 'chest', 'secondary');
  assert.deepEqual(roles, {});
});

test('listy mięśni w stałej kolejności i liczniki przód/tył', () => {
  const roles = { triceps: 'secondary', chest: 'primary', lateralDelts: 'secondary' };
  assert.deepEqual(rolesToLists(roles), { primaryMuscles: ['chest'], secondaryMuscles: ['lateralDelts', 'triceps'] });
  assert.deepEqual(countBySide(roles), { front: 2, back: 2 });
});

test('walidacja: nazwa, duplikat i mięsień główny', () => {
  assert.deepEqual(validateCustomExerciseDraft({ name: ' ', roles: {} }), {
    name: 'Wpisz nazwę ćwiczenia',
    muscles: 'Zaznacz przynajmniej jeden mięsień główny',
  });
  assert.deepEqual(validateCustomExerciseDraft({ name: 'Plank', roles: { abs: 'secondary' } }).muscles,
    'Zaznacz przynajmniej jeden mięsień główny');
  assert.equal(validateCustomExerciseDraft({ name: 'wyciskanie  HANTLI', roles: { chest: 'primary' } }, ['Wyciskanie hantli']).name,
    'Masz już ćwiczenie o tej nazwie');
  assert.deepEqual(validateCustomExerciseDraft({ name: 'Nowe', roles: { chest: 'primary' } }), {});
});

test('wiersz z bazy → ćwiczenie apki, mapa mięśni i biblioteka', () => {
  const custom = fromRow(row);
  assert.equal(custom.id, 'custom-5f0c1c9e-1111-4222-8333-944444444444');
  assert.ok(isCustomExerciseId(custom.id));
  assert.equal(custom.name, 'Wyciskanie hantli z rotacją');
  assert.deepEqual(custom.secondaryMuscles, ['triceps', 'frontDelts']);
  assert.deepEqual(toMuscleAssignments(custom), [
    { muscleId: 'chest', role: 'primary' },
    { muscleId: 'triceps', role: 'secondary' },
    { muscleId: 'frontDelts', role: 'secondary' },
  ]);
  const lib = toLibraryExercise(custom);
  assert.equal(lib.category, 'Klatka');
  assert.deepEqual(lib.primaryMuscles, ['Klatka piersiowa']);
  assert.equal(fromRow({ ...row, primary_muscles: ['nieznany'] }), null);
  assert.equal(fromRow({ ...row, tracking_type: 'cos' }).trackingType, 'weight');
});

test('własne ćwiczenia ramion trafiają do osobnych kategorii biblioteki', () => {
  const categoryFor = (muscleId) => toLibraryExercise({
    ...fromRow({ ...row, primary_muscles: [muscleId] }),
    name: `Ćwiczenie ${muscleId}`,
  }).category;

  assert.equal(categoryFor('biceps'), 'Biceps');
  assert.equal(categoryFor('triceps'), 'Triceps');
  assert.equal(categoryFor('forearms'), 'Przedramię');
});

test('podpisy kolumn serii wg typu', () => {
  assert.equal(trackingLabels('time').weight, null);
  assert.equal(trackingLabels('time').reps, 'SEK.');
  assert.equal(trackingLabels('bodyweight').weight, '+KG');
  assert.equal(trackingLabels(undefined).weight, 'KG');
});
