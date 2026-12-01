import test from 'node:test';
import assert from 'node:assert/strict';

import { dayKey, formatWeekRange, groupByDay, monthCells, recentDays, weeksOfMonth, workoutsLabel } from '../src/lib/training-calendar.ts';

const at = (year, month, day, hour = 18) => new Date(year, month, day, hour).getTime();
const sessions = [
  { completedAt: at(2026, 10, 30), duration: 95 },
  { completedAt: at(2026, 10, 27), duration: 130 },
  { completedAt: at(2026, 10, 26), duration: 165 },
  { completedAt: at(2026, 10, 26, 8), duration: 20 },
];

test('November 2026 grid starts on Sunday column (6 empty cells)', () => {
  const cells = monthCells(2026, 10);
  assert.equal(cells.filter((cell) => cell === null).length, 6);
  assert.equal(cells.length, 36);
  assert.equal(dayKey(cells[6]), '2026-11-01');
});

test('group by local day', () => {
  const byDay = groupByDay(sessions);
  assert.equal(byDay.get('2026-11-26').length, 2);
  assert.equal(byDay.has('2026-11-28'), false);
});

test('weeks of month, newest first, with counts and minutes', () => {
  const weeks = weeksOfMonth(2026, 10, groupByDay(sessions));
  assert.equal(formatWeekRange(weeks[0].start, weeks[0].end), '30 lis–6 gru');
  assert.equal(weeks[0].count, 1);
  assert.equal(formatWeekRange(weeks[1].start, weeks[1].end), '23–29 lis');
  assert.equal(weeks[1].count, 3);
  assert.equal(weeks[1].minutes, 315);
  assert.deepEqual(weeks[1].days, [false, false, false, true, true, false, false]);
  assert.equal(formatWeekRange(weeks.at(-1).start, weeks.at(-1).end), '26 paź–1 lis');
});

test('recent 14 days and Polish plural', () => {
  const days = recentDays(sessions, 14, new Date(2026, 11, 1));
  assert.equal(days.length, 14);
  assert.equal(days[12], true);
  assert.equal(days[13], false);
  assert.equal(workoutsLabel(1), '1 trening');
  assert.equal(workoutsLabel(3), '3 treningi');
  assert.equal(workoutsLabel(12), '12 treningów');
});
