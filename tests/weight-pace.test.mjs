import test from 'node:test';
import assert from 'node:assert/strict';

import { dailyKcalDelta, formatTargetDate, isAggressivePace, kcalForPace, weeksToTarget, withPace } from '../src/lib/weight-pace.ts';

test('pace → daily kcal change (7700 kcal per kg)', () => {
  assert.equal(dailyKcalDelta('cut', 0.5), -550);
  assert.equal(dailyKcalDelta('cut', 0.25), -280);
  assert.equal(dailyKcalDelta('bulk', 0.25), 280);
  assert.equal(dailyKcalDelta('maintain', 0.5), 0);
});

test('kcal target never below BMR on a cut', () => {
  assert.deepEqual(kcalForPace(2860, 1845, 'cut', 0.5), { kcal: 2310, floored: false });
  assert.deepEqual(kcalForPace(2000, 1700, 'cut', 1), { kcal: 1700, floored: true });
  assert.deepEqual(kcalForPace(2255, 1701, 'cut', 0.5), { kcal: 1710, floored: false });
  assert.deepEqual(kcalForPace(2000, 1701, 'cut', 1), { kcal: 1710, floored: true });
  assert.deepEqual(kcalForPace(2860, 1845, 'bulk', 0.25), { kcal: 3140, floored: false });
});

test('weeks to target weight and warnings', () => {
  assert.equal(weeksToTarget('cut', 75, 70, 0.5), 10);
  assert.equal(weeksToTarget('cut', 75, 78, 0.5), null);
  assert.equal(weeksToTarget('bulk', 75, 78, 0.25), 12);
  assert.equal(isAggressivePace('cut', 75, 1), true);
  assert.equal(isAggressivePace('cut', 75, 0.5), false);
  assert.equal(formatTargetDate(10, new Date(2026, 11, 1)), '9 lut 2027');
});

test('withPace: manual kcal wins, maintain untouched', () => {
  assert.equal(withPace({ goal: 'cut', weeklyPaceKg: 0.5 }, 2860, 1845).kcalTarget, 2310);
  assert.equal(withPace({ goal: 'cut', weeklyPaceKg: 0.5, kcalTarget: 2000 }, 2860, 1845).kcalTarget, 2000);
  assert.equal(withPace({ goal: 'maintain', weeklyPaceKg: 0.5 }, 2860, 1845).kcalTarget, undefined);
});
