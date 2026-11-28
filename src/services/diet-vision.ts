import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

import { parseDietVisionItems, type DietVisionItem } from '@/lib/diet-vision';

export async function compressMealPhoto(uri: string): Promise<string> {
  const image = await ImageManipulator.manipulate(uri, { maxWidth: 800 }).renderAsync();
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.6, base64: true });
  if (!result.base64) throw new Error('Nie udało się przygotować zdjęcia do analizy.');
  return result.base64;
}

export async function analyzeMealPhoto(
  base64: string | null,
  accessToken: string | null,
  description?: string,
): Promise<DietVisionItem[]> {
  if (!accessToken) throw new Error('Zaloguj się ponownie, aby analizować posiłki.');
  if (!base64 && !description?.trim()) throw new Error('Dodaj zdjęcie lub opisz danie.');

  const apiUrl = process.env.EXPO_PUBLIC_DIET_VISION_API_URL?.trim()
    || (Platform.OS === 'web' ? '/api/diet-vision' : 'https://gymapp-one-lemon.vercel.app/api/diet-vision');

  let response: Response;
  try {
    response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...(base64 ? { image: base64, mimeType: 'image/jpeg' } : {}),
        ...(description?.trim() ? { description: description.trim().slice(0, 500) } : {}),
      }),
    });
  } catch {
    throw new Error('Nie można połączyć się z analizą dania. Sprawdź połączenie internetowe.');
  }

  const result = await response.json().catch(() => null) as unknown;
  if (!response.ok) {
    const message = typeof result === 'object' && result !== null && 'error' in result && typeof result.error === 'string'
      ? result.error
      : 'Nie udało się przeanalizować dania.';
    throw new Error(message);
  }

  const items = parseDietVisionItems(result);
  if (!items) throw new Error('Analiza dania zwróciła nieprawidłowy wynik.');
  return items;
}
