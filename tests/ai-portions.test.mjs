import test from 'node:test';
import assert from 'node:assert/strict';

import { clampGrams, foodKind, formatAmount, scaleMacros, suggestPortions, sumMacros } from '../src/lib/diet/ai-portions.ts';

test('rozpoznaje napoje', () => {
  assert.equal(foodKind('Coca-Cola 0,5 l'), 'drink');
  assert.equal(foodKind('Sok pomarańczowy'), 'drink');
  assert.equal(foodKind('Kanapka z szynką i serem'), 'food');
});

test('porcje: napój = szklanka/puszka/butelka, jedzenie = ½–2 porcji AI', () => {
  assert.deepEqual(suggestPortions('Coca-Cola 0,5 l', 500).map((p) => p.grams), [250, 330, 500, 1000]);
  assert.deepEqual(suggestPortions('Kanapka', 150).map((p) => [p.grams, p.label]), [[75, '½ porcji'], [150, '1 porcja'], [225, '1,5 porcji'], [300, '2 porcje']]);
});

test('przeliczanie makro i suma składników', () => {
  const cola = { per100: { kcal: 42, protein: 0, carbs: 10.6, fat: 0 }, grams: 500 };
  assert.deepEqual(scaleMacros(cola.per100, 500), { kcal: 210, protein: 0, carbs: 53, fat: 0 });
  const total = sumMacros([cola, { per100: { kcal: 250, protein: 13, carbs: 25, fat: 10 }, grams: 150 }]);
  assert.equal(Math.round(total.kcal), 585);
  assert.equal(formatAmount(total.carbs), '90,5');
});

test('gramy: liczby całkowite 0–5000', () => {
  assert.equal(clampGrams(-10), 0);
  assert.equal(clampGrams(512.6), 513);
  assert.equal(clampGrams(9000), 5000);
  assert.equal(clampGrams(Number.NaN), 0);
});
