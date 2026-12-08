import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatLifted,
  formatTrainingSince,
  getProfileStats,
  parseNumber,
  workoutsLabel,
} from '../src/lib/profile-stats.ts';

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const now = new Date(2026, 11, 10, 18); // czwartek 10.12.2026

const sessions = [
  { completedAt: at(2026, 9, 14), exercisePerformance: [{ sets: [{ weight: '100', reps: '5' }] }] },
  { completedAt: at(2026, 12, 1), exercisePerformance: [{ sets: [{ weight: '50', reps: '10' }] }] },
  { completedAt: at(2026, 12, 8), exercisePerformance: [{ sets: [{ weight: '52,5', reps: '4' }, { weight: '', reps: '12' }] }] },
  { completedAt: at(2026, 12, 9), exercisePerformance: [{ sets: [{ weight: '60', reps: '10' }] }] },
  { completedAt: at(2026, 12, 10), exercisePerformance: [] },
];

test('parseNumber czyta przecinek i ignoruje puste', () => {
  assert.equal(parseNumber('52,5'), 52.5);
  assert.equal(parseNumber(''), 0);
  assert.equal(parseNumber('abc'), 0);
});

test('passa, liczba treningów, tydzień i ciężar', () => {
  const stats = getProfileStats(sessions, now);
  assert.equal(stats.streak, 3);
  assert.equal(stats.totalWorkouts, 5);
  assert.equal(stats.liftedKg, 500 + 500 + 210 + 600);
  assert.equal(stats.doneThisWeek, 3);
  assert.deepEqual(stats.weekDays.map((day) => day.done), [false, true, true, true, false, false, false]);
  assert.equal(stats.weekDays.findIndex((day) => day.today), 3);
});

test('objętość tygodniowa: ostatni element to bieżący tydzień', () => {
  const stats = getProfileStats(sessions, now);
  assert.equal(stats.weeklyVolumes.length, 7);
  assert.equal(stats.weeklyVolumes[6], 810);
  assert.equal(stats.weeklyVolumes[5], 500);
  assert.equal(stats.volumeChangePct, 62);
});

test('passa trwa do końca dnia, a dzień przerwy ją zeruje', () => {
  assert.equal(getProfileStats([{ completedAt: at(2026, 12, 9) }], now).streak, 1);
  assert.equal(getProfileStats([{ completedAt: at(2026, 12, 8) }], now).streak, 0);
  assert.equal(getProfileStats([], now).streak, 0);
});

test('formatowanie tekstów', () => {
  assert.equal(formatLifted(18400), '18,4 t');
  assert.equal(formatLifted(850), '850 kg');
  assert.equal(formatTrainingSince(at(2026, 9, 14)), 'Trenuje od września 2026');
  assert.equal(formatTrainingSince(null), 'Pierwszy trening przed Tobą');
  assert.deepEqual([1, 2, 5, 12, 22, 27].map(workoutsLabel), ['trening', 'treningi', 'treningów', 'treningów', 'treningi', 'treningów']);
});
