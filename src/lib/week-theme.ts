export const WEEK_THEMES = [
  {
    "id": "peak",
    "label": "Szczyt"
  },
  {
    "id": "aurora",
    "label": "Zorza"
  },
  {
    "id": "track",
    "label": "Bieżnia"
  },
  {
    "id": "contours",
    "label": "Poziomice"
  },
  {
    "id": "torii",
    "label": "Torii"
  },
  {
    "id": "plate",
    "label": "Talerz"
  },
  {
    "id": "rocket",
    "label": "Rakieta"
  },
  {
    "id": "flames",
    "label": "Płomienie"
  },
  {
    "id": "classic",
    "label": "GymLog"
  },
  {
    "id": "lighthouse",
    "label": "Latarnia"
  },
  {
    "id": "stadium",
    "label": "Stadion"
  },
  {
    "id": "music",
    "label": "Muzyka"
  },
  {
    "id": "coast",
    "label": "Wybrzeże"
  },
  {
    "id": "boxing",
    "label": "Boks"
  },
  {
    "id": "mma",
    "label": "MMA"
  },
  {
    "id": "karate",
    "label": "Karate"
  }
] as const;

export type WeekTheme = (typeof WEEK_THEMES)[number]['id'];
export const DEFAULT_WEEK_THEME: WeekTheme = 'classic';

export function isWeekTheme(value: unknown): value is WeekTheme {
  return WEEK_THEMES.some(({ id }) => id === value);
}
