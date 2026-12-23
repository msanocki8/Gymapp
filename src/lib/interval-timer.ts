export const TIMER_DISCIPLINES = ['Boks', 'Kickboxing', 'MMA'] as const;

export type TimerDiscipline = (typeof TIMER_DISCIPLINES)[number];
export type IntervalTimerConfig = {
  discipline: TimerDiscipline;
  rounds: number;
  roundSeconds: number;
  breakSeconds: number;
};

export type IntervalTimerPhase = 'round' | 'rest' | 'complete';
export type IntervalTimerSnapshot = {
  phase: IntervalTimerPhase;
  round: number;
  remainingSeconds: number;
};

export type IntervalTimerRouteParams = {
  discipline: string;
  rounds: string;
  roundMinutes: string;
  roundSeconds: string;
  breakMinutes: string;
  breakSeconds: string;
};

function readInteger(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value !== 'string' || !/^\d{1,2}$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

export function parseIntervalTimerConfig(
  values: Record<string, unknown>,
): IntervalTimerConfig | null {
  const discipline = values.discipline;
  if (typeof discipline !== 'string') return null;
  const parsedDiscipline = TIMER_DISCIPLINES.find((item) => item === discipline);
  if (!parsedDiscipline) return null;

  const rounds = readInteger(values.rounds);
  const roundMinutes = readInteger(values.roundMinutes);
  const roundSecondsPart = readInteger(values.roundSeconds);
  const breakMinutes = readInteger(values.breakMinutes);
  const breakSecondsPart = readInteger(values.breakSeconds);

  if (
    rounds === null ||
    rounds < 1 ||
    rounds > 30 ||
    roundMinutes === null ||
    roundMinutes > 60 ||
    roundSecondsPart === null ||
    roundSecondsPart > 59 ||
    breakMinutes === null ||
    breakMinutes > 10 ||
    breakSecondsPart === null ||
    breakSecondsPart > 59
  ) {
    return null;
  }

  const roundDuration = roundMinutes * 60 + roundSecondsPart;
  const breakDuration = breakMinutes * 60 + breakSecondsPart;
  if (roundDuration < 10 || roundDuration > 3600 || breakDuration > 600) return null;

  return {
    discipline: parsedDiscipline,
    rounds,
    roundSeconds: roundDuration,
    breakSeconds: breakDuration,
  };
}

export function getIntervalTimerRouteParams(
  config: IntervalTimerConfig,
): IntervalTimerRouteParams {
  const formatPart = (value: number) => String(value).padStart(2, '0');
  return {
    discipline: config.discipline,
    rounds: String(config.rounds),
    roundMinutes: formatPart(Math.floor(config.roundSeconds / 60)),
    roundSeconds: formatPart(config.roundSeconds % 60),
    breakMinutes: formatPart(Math.floor(config.breakSeconds / 60)),
    breakSeconds: formatPart(config.breakSeconds % 60),
  };
}

export function getIntervalTimerSnapshot(
  config: IntervalTimerConfig,
  startedAt: number,
  now: number,
): IntervalTimerSnapshot {
  let phase: IntervalTimerPhase = 'round';
  let round = 1;
  let phaseEndsAt = startedAt + config.roundSeconds * 1000;

  while (phase !== 'complete' && now >= phaseEndsAt) {
    if (phase === 'rest') {
      round += 1;
      phase = 'round';
      phaseEndsAt += config.roundSeconds * 1000;
    } else if (round === config.rounds) {
      phase = 'complete';
    } else if (config.breakSeconds > 0) {
      phase = 'rest';
      phaseEndsAt += config.breakSeconds * 1000;
    } else {
      round += 1;
      phaseEndsAt += config.roundSeconds * 1000;
    }
  }

  return {
    phase,
    round,
    remainingSeconds: phase === 'complete'
      ? 0
      : Math.max(0, Math.ceil((phaseEndsAt - now) / 1000)),
  };
}

/** A manual skip can end this phase, but cannot consume time from the next one. */
export function adjustIntervalTimerOffset(offset: number, virtualNow: number, phaseEndsAt: number, seconds: number) {
  return offset - seconds * 1000 - Math.max(0, virtualNow - seconds * 1000 - phaseEndsAt);
}


export function formatIntervalTimerClock(seconds: number): string {
  const wholeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(wholeSeconds / 60);
  const remainingSeconds = wholeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
}
