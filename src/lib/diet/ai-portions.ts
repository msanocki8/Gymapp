// Pure helpers for the "Pomiar z agentem AI" result screen – no React, easy to test.

export type PortionIcon = 'glass' | 'can' | 'bottle' | 'bigBottle' | 'portion';
export type PortionPreset = { grams: number; label: string; icon: PortionIcon };
export type FoodKind = 'drink' | 'food';

const DRINK_WORDS = [
  'napój', 'napoj', 'cola', 'pepsi', 'sok', 'woda', 'mleko', 'kefir', 'jogurt pitny', 'herbata', 'kawa',
  'piwo', 'wino', 'lemoniada', 'energetyk', 'shake', 'koktajl', 'smoothie', 'izotonik', 'sprite', 'fanta',
];

export function foodKind(name: string): FoodKind {
  const lower = name.toLocaleLowerCase('pl-PL');
  return DRINK_WORDS.some((word) => lower.includes(word)) || /\b\d+([,.]\d+)?\s?(ml|l)\b/.test(lower) ? 'drink' : 'food';
}

/** Quick portions shown as pictures: drinks get glass / can / bottle / big bottle, food gets ½–2 of the AI portion. */
export function suggestPortions(name: string, aiGrams: number): PortionPreset[] {
  if (foodKind(name) === 'drink') {
    return [
      { grams: 250, label: '250 g', icon: 'glass' },
      { grams: 330, label: '330 g', icon: 'can' },
      { grams: 500, label: '500 g', icon: 'bottle' },
      { grams: 1000, label: '1000 g', icon: 'bigBottle' },
    ];
  }
  const base = Math.max(10, Math.round(aiGrams || 100));
  return [
    { grams: Math.round(base / 2), label: '½ porcji', icon: 'portion' },
    { grams: base, label: '1 porcja', icon: 'portion' },
    { grams: Math.round(base * 1.5), label: '1,5 porcji', icon: 'portion' },
    { grams: base * 2, label: '2 porcje', icon: 'portion' },
  ];
}

export type Per100Values = { kcal: number; protein: number; carbs: number; fat: number };

export function scaleMacros(per100: Per100Values, grams: number): Per100Values {
  const factor = Math.max(0, grams) / 100;
  return {
    kcal: per100.kcal * factor,
    protein: per100.protein * factor,
    carbs: per100.carbs * factor,
    fat: per100.fat * factor,
  };
}

export function sumMacros(items: readonly { per100: Per100Values; grams: number }[]): Per100Values {
  return items.reduce((total, item) => {
    const scaled = scaleMacros(item.per100, item.grams);
    return {
      kcal: total.kcal + scaled.kcal,
      protein: total.protein + scaled.protein,
      carbs: total.carbs + scaled.carbs,
      fat: total.fat + scaled.fat,
    };
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
}

/** 37.5 → "37,5", 210 → "210". */
export function formatAmount(value: number, decimals = 1) {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return String(rounded).replace('.', ',');
}

/** Clamp typed or stepped grams to 0–5000, whole numbers. */
export function clampGrams(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(5000, Math.max(0, Math.round(value)));
}
