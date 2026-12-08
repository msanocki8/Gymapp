import test from 'node:test';
import assert from 'node:assert/strict';

import {
  estimateOneRepMax,
  formatSets,
  getExerciseHistory,
  getExerciseRecords,
  parseNumber,
} from '../src/lib/exercise-stats.ts';

const bench = { id: 'bench-press', name: 'Wyciskanie sztangi na ławce płaskiej' };
const sessions = [
  {
    id: 's1', name: 'Push', completedAt: 1000,
    exercisePerformance: [
      { name: bench.name, exerciseId: 'bench-press', sets: [{ weight: '50', reps: '5' }, { weight: '20', reps: '10' }, { weight: '20', reps: '14' }] },
      { name: 'Dipy', exerciseId: 'dips', sets: [{ weight: '', reps: '12' }] },
    ],
  },
  {
    id: 's2', name: 'FBW', completedAt: 2000,
    exercisePerformance: [
      // stary zapis bez exerciseId – dopasowanie po nazwie
      { name: bench.name, sets: [{ weight: '47,5', reps: '6' }, { weight: '', reps: '' }, { weight: '200', reps: '8?12' }] },
    ],
  },
];

test('liczby: przecinek, zakres z planu, puste', () => {
  assert.equal(parseNumber('22,5'), 22.5);
  assert.equal(parseNumber('8–12'), null);
  assert.equal(parseNumber(''), null);
  assert.equal(parseNumber('abc'), null);
});

test('rekordy: najciężej, ~1RM, najwięcej powtórzeń, objętość', () => {
  const records = getExerciseRecords(sessions, bench);
  assert.deepEqual(records.heaviest, { weight: 50, reps: 5, completedAt: 1000 });
  assert.equal(records.oneRepMax.kg, estimateOneRepMax(50, 5));
  assert.deepEqual(records.mostReps, { weight: 20, reps: 14, completedAt: 1000 });
  assert.deepEqual(records.bestVolume, { kg: 50 * 5 + 20 * 10 + 20 * 14, completedAt: 1000 });
});

test('historia: najnowsze pierwsze, puste serie pominięte, dopasowanie po nazwie', () => {
  const history = getExerciseHistory(sessions, bench);
  assert.deepEqual(history.map((entry) => entry.sessionId), ['s2', 's1']);
  assert.deepEqual(history[0].sets, [{ weight: 47.5, reps: 6 }]);
  assert.equal(formatSets(history[1].sets), '50×5, 20×10, 20×14');
});

test('ćwiczenie bez ciężaru i bez historii', () => {
  const dips = getExerciseRecords(sessions, { id: 'dips', name: 'Dipy' });
  assert.equal(dips.heaviest, null);
  assert.deepEqual(dips.mostReps, { weight: 0, reps: 12, completedAt: 1000 });
  assert.equal(formatSets([{ weight: null, reps: 12 }]), '×12');
  assert.deepEqual(getExerciseHistory(sessions, { id: 'x', name: 'Nic' }), []);
});
