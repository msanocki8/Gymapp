/**
 * Czyste obliczenia kalendarza treningów (bez React Native) – testy w tests/training-calendar.test.mjs.
 * Tydzień zaczyna się w poniedziałek, daty lokalne.
 */

export const MONTH_NAMES = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
export const MONTH_SHORT = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
export const WEEKDAY_SHORT = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'];
const WEEKDAY_FULL = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];

export function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function parseDayKey(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function startOfWeek(date: Date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

/** Sesje pogrupowane po dniu (klucz RRRR-MM-DD). */
export function groupByDay<T extends { completedAt: number }>(sessions: readonly T[]) {
  const map = new Map<string, T[]>();
  for (const session of sessions) {
    const key = dayKey(new Date(session.completedAt));
    const list = map.get(key);
    if (list) list.push(session);
    else map.set(key, [session]);
  }
  return map;
}

/** Komórki siatki miesiąca: null = puste pole przed 1. dniem. */
export function monthCells(year: number, month: number): (Date | null)[] {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array.from({ length: offset }, () => null);
  for (let day = 1; day <= days; day += 1) cells.push(new Date(year, month, day));
  return cells;
}

export type WeekSummary = { start: Date; end: Date; days: boolean[]; count: number; minutes: number };

/** Tygodnie dotykające miesiąca, od najnowszego. */
export function weeksOfMonth<T extends { completedAt: number; duration: number }>(year: number, month: number, byDay: Map<string, T[]>): WeekSummary[] {
  const weeks: WeekSummary[] = [];
  const first = new Date(year, month, 1);
  let start = startOfWeek(new Date(year, month + 1, 0));
  while (new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6) >= first) {
    const days: boolean[] = [];
    let count = 0;
    let minutes = 0;
    for (let index = 0; index < 7; index += 1) {
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
      const list = byDay.get(dayKey(day)) ?? [];
      days.push(list.length > 0);
      count += list.length;
      minutes += list.reduce((sum, session) => sum + session.duration, 0);
    }
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    weeks.push({ start, end, days, count, minutes });
    start = new Date(start.getFullYear(), start.getMonth(), start.getDate() - 7);
  }
  return weeks;
}

/** Ostatnie `count` dni do dziś (najstarszy pierwszy): czy był trening. */
export function recentDays<T extends { completedAt: number }>(sessions: readonly T[], count = 14, today = new Date()) {
  const byDay = groupByDay(sessions);
  return Array.from({ length: count }, (_, index) => {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (count - 1 - index));
    return byDay.has(dayKey(day));
  });
}

export function formatWeekRange(start: Date, end: Date) {
  return start.getMonth() === end.getMonth()
    ? `${start.getDate()}–${end.getDate()} ${MONTH_SHORT[end.getMonth()]}`
    : `${start.getDate()} ${MONTH_SHORT[start.getMonth()]}–${end.getDate()} ${MONTH_SHORT[end.getMonth()]}`;
}

export function formatDayTitle(key: string) {
  const date = parseDayKey(key);
  return `${WEEKDAY_FULL[date.getDay()]}, ${date.getDate()} ${MONTH_SHORT[date.getMonth()]}`;
}

export function workoutsLabel(count: number) {
  if (count === 1) return '1 trening';
  const lastTwo = count % 100;
  const last = count % 10;
  return `${count} ${last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'treningi' : 'treningów'}`;
}
