import test from 'node:test';
import assert from 'node:assert/strict';

import {
  adjustIntervalTimerOffset,
  formatIntervalTimerClock,
  getIntervalTimerSnapshot,
  parseIntervalTimerConfig,
} from '../src/lib/interval-timer.ts';

const validInput = {
  discipline: 'Boks',
  rounds: '2',
  roundMinutes: '00',
  roundSeconds: '10',
  breakMinutes: '00',
  breakSeconds: '02',
};

test('timer config accepts valid round and rest durations', () => {
  assert.deepEqual(parseIntervalTimerConfig(validInput), {
    discipline: 'Boks',
    rounds: 2,
    roundSeconds: 10,
    breakSeconds: 2,
  });
});

test('timer config rejects invalid round counts and durations', () => {
  assert.equal(parseIntervalTimerConfig({ ...validInput, rounds: '31' }), null);
  assert.equal(parseIntervalTimerConfig({ ...validInput, roundSeconds: '09' }), null);
  assert.equal(parseIntervalTimerConfig({ ...validInput, breakSeconds: '60' }), null);
  assert.equal(parseIntervalTimerConfig({ ...validInput, discipline: 'Unknown' }), null);
});

test('timer snapshot advances through work, rest, and completion at deadlines', () => {
  const config = parseIntervalTimerConfig(validInput);
  assert.ok(config);
  const startedAt = 10_000;

  assert.deepEqual(getIntervalTimerSnapshot(config, startedAt, startedAt), {
    phase: 'round',
    round: 1,
    remainingSeconds: 10,
  });
  assert.deepEqual(getIntervalTimerSnapshot(config, startedAt, startedAt + 10_000), {
    phase: 'rest',
    round: 1,
    remainingSeconds: 2,
  });
  assert.deepEqual(getIntervalTimerSnapshot(config, startedAt, startedAt + 12_000), {
    phase: 'round',
    round: 2,
    remainingSeconds: 10,
  });
  assert.deepEqual(getIntervalTimerSnapshot(config, startedAt, startedAt + 22_000), {
    phase: 'complete',
    round: 2,
    remainingSeconds: 0,
  });
});

test('timer catches up after sleep and handles zero-length breaks', () => {
  const config = parseIntervalTimerConfig({ ...validInput, breakSeconds: '00' });
  assert.ok(config);
  const startedAt = 5_000;

  assert.deepEqual(getIntervalTimerSnapshot(config, startedAt, startedAt + 10_000), {
    phase: 'round',
    round: 2,
    remainingSeconds: 10,
  });
  assert.deepEqual(getIntervalTimerSnapshot(config, startedAt, startedAt + 25_000), {
    phase: 'complete',
    round: 2,
    remainingSeconds: 0,
  });
});

test('timer clock formatting stays non-negative and zero-padded', () => {
  assert.equal(formatIntervalTimerClock(65), '01:05');
  assert.equal(formatIntervalTimerClock(-5), '00:00');
});

test('a 15-second adjustment can enter and re-enter the warning window at nine seconds', () => {
  const config = { discipline: 'Boks', rounds: 2, roundSeconds: 180, breakSeconds: 30 };
  const now = 156_100;
  let offset = adjustIntervalTimerOffset(0, now, 180_000, -15);
  assert.equal(getIntervalTimerSnapshot(config, 0, now + offset).remainingSeconds, 9);
  offset = adjustIntervalTimerOffset(offset, now + offset, 180_000, 15);
  assert.equal(getIntervalTimerSnapshot(config, 0, now + offset).remainingSeconds, 24);
  offset = adjustIntervalTimerOffset(offset, now + offset, 180_000, -15);
  assert.equal(getIntervalTimerSnapshot(config, 0, now + offset).remainingSeconds, 9);
});

test('skipping the final nine seconds leaves the next break intact', () => {
  const config = { discipline: 'Boks', rounds: 2, roundSeconds: 180, breakSeconds: 30 };
  const now = 171_100;
  const offset = adjustIntervalTimerOffset(0, now, 180_000, -15);
  assert.deepEqual(getIntervalTimerSnapshot(config, 0, now + offset), {
    phase: 'rest', round: 1, remainingSeconds: 30,
  });
});
