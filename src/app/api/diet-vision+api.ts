import { parseDietVisionItems } from '@/lib/diet-vision';
import { recordDietVisionFailure } from '@/lib/diet-vision-diagnostics';

const maxRequestBytes = 3_500_000;
const maxImageLength = 3_400_000;
const maxDescriptionLength = 500;
const geminiTimeoutMs = 50_000;
const geminiRetryDelayMs = 500;
const retryableGeminiStatuses = new Set([500, 502, 503, 504]);
const geminiModels = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] as const;
const allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp'];

async function fetchGeminiWithFallback(init: RequestInit, signal: AbortSignal, attempts: string[]) {
  for (const [index, model] of geminiModels.entries()) {
    signal.throwIfAborted();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const response = await fetch(url, { ...init, signal }).catch(() => null);
    attempts.push(`${model}:${response?.status ?? (signal.aborted ? 'timeout' : 'network')}`);
    if (response?.ok) return response;

    if (index === geminiModels.length - 1 || signal.aborted || (response && !retryableGeminiStatuses.has(response.status))) {
      if (response) return response;
      throw new Error('Gemini request failed');
    }

    void response?.body?.cancel().catch(() => {});
    await new Promise<void>((resolve) => setTimeout(resolve, geminiRetryDelayMs));
  }
  throw new Error('Gemini request failed');
}

function jsonResponse(body: Record<string, unknown>, status: number) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function authenticateRequest(request: Request): Promise<{ userId: string } | 401 | 503> {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!token) return 401;
  if (!supabaseUrl || !anonKey) return 503;

  try {
    const response = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5_000),
    });
    if (response.ok) {
      const user: unknown = await response.json();
      return isRecord(user) && typeof user.id === 'string' ? { userId: user.id } : 503;
    }
    if (response.status === 401 || response.status === 403) return 401;
    return 503;
  } catch {
    return 503;
  }
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  const auth = await authenticateRequest(request);
  if (auth === 401) {
    console.warn('Diet vision session rejected', { status: 401 });
    return jsonResponse({ error: 'Sesja wygasła lub jest nieprawidłowa. Zaloguj się ponownie.' }, 401);
  }
  if (auth === 503) {
    console.warn('Diet vision session verification unavailable');
    return jsonResponse({ error: 'Nie można teraz zweryfikować sesji. Spróbuj ponownie za chwilę.' }, 503);
  }

  let descriptionLength = 0;
  let imageLength = 0;
  let imageType: string | null = null;
  const attempts: string[] = [];

  const record = (code: string, status: number) => recordDietVisionFailure({
    user_id: auth.userId,
    code,
    http_status: status,
    elapsed_ms: Math.round(performance.now() - startedAt),
    description_length: descriptionLength,
    image_length: imageLength,
    image_type: imageType,
    attempts,
  });

  const fail = async (code: string, status: number, error: string) => {
    await record(code, status);
    return jsonResponse({ error }, status);
  };

  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > maxRequestBytes) {
    return fail('request_too_large', 413, 'Dane analizy są zbyt duże. Spróbuj użyć mniejszego zdjęcia.');
  }

  let body: unknown;
  try {
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > maxRequestBytes) {
      return fail('request_too_large', 413, 'Dane analizy są zbyt duże. Spróbuj użyć mniejszego zdjęcia.');
    }
    body = JSON.parse(rawBody);
  } catch {
    return fail('invalid_request_json', 400, 'Nieprawidłowy format danych. Oczekiwano JSON.');
  }

  if (isRecord(body)) {
    descriptionLength = typeof body.description === 'string' ? Math.min(body.description.length, 32_767) : 0;
    imageLength = typeof body.image === 'string' ? body.image.length : 0;
    imageType = typeof body.mimeType === 'string' && allowedImageTypes.includes(body.mimeType) ? body.mimeType : null;
  }

  if (
    !isRecord(body)
    || (body.image !== undefined && typeof body.image !== 'string')
    || (typeof body.image === 'string' && (
      body.image.length > maxImageLength
      || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.image)
      || !imageType
    ))
    || (body.description !== undefined
      && (typeof body.description !== 'string' || body.description.length > maxDescriptionLength))
  ) {
    return fail('invalid_input', 400, 'Nieprawidłowe lub zbyt duże dane analizy.');
  }

  const image = typeof body.image === 'string' ? body.image : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!image && !description) {
    return fail('missing_input', 400, 'Dodaj zdjęcie lub opisz danie.');
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return fail('missing_gemini_key', 503, 'Analiza AI nie jest skonfigurowana na serwerze. Brakuje klucza API Gemini.');
  }

  const prompt = `${image
    ? 'Rozpoznaj widoczne na zdjęciu składniki jedzenia i oszacuj ich porcje.'
    : 'Na podstawie opisu użytkownika oszacuj typowe składniki i porcje tego dania.'} Odpowiedz wyłącznie poprawnym JSON-em zgodnym ze schematem. Wszystkie nazwy podaj po polsku. Dla każdego składnika podaj gramaturę porcji oraz kalorie, białko, węglowodany i tłuszcz dla tej porcji. Jeśli użytkownik doprecyzował markę lub nazwę dania, uwzględnij tę informację i użyj wiarygodnych znanych wartości odżywczych, jeśli je znasz; nie przedstawiaj niepewnych danych jako dokładnych. Nie dodawaj sztućców, naczyń ani niepewnych składników. Jeśli nie da się wiarygodnie oszacować składników, zwróć {"items":[]}.`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), geminiTimeoutMs);
  let response: Response;
  try {
    response = await fetchGeminiWithFallback(
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              ...(description ? [{ text: `Doprecyzowanie dania przez użytkownika: ${description}` }] : []),
              ...(image ? [{ inline_data: { mime_type: body.mimeType, data: image } }] : []),
            ],
          }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 1800,
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                items: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      name: { type: 'STRING' },
                      estimated_grams: { type: 'NUMBER' },
                      calories: { type: 'NUMBER' },
                      protein: { type: 'NUMBER' },
                      carbs: { type: 'NUMBER' },
                      fat: { type: 'NUMBER' },
                    },
                    required: ['name', 'estimated_grams', 'calories', 'protein', 'carbs', 'fat'],
                  },
                },
              },
              required: ['items'],
            },
          },
        }),
      },
      controller.signal,
      attempts,
    );
  } catch {
    if (controller.signal.aborted) {
      return fail('gemini_timeout', 504, 'Analiza dania przekroczyła limit czasu. Spróbuj ponownie.');
    }
    return fail('gemini_network', 502, 'Nie udało się połączyć z Gemini. Sprawdź połączenie i spróbuj ponownie.');
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    if (response.status === 429) {
      return fail('gemini_http', 429, 'Limit zapytań Gemini został osiągnięty. Spróbuj ponownie później.');
    }
    if ([401, 403].includes(response.status)) {
      return fail('gemini_http', 502, 'Gemini odrzuciło klucz API skonfigurowany na serwerze aplikacji.');
    }
    if (response.status === 400) {
      return fail('gemini_http', 502, 'Gemini odrzuciło żądanie analizy (HTTP 400).');
    }
    if (response.status === 404) {
      return fail('gemini_http', 502, 'Model Gemini jest niedostępny dla klucza API serwera aplikacji.');
    }
    return fail('gemini_http', 502, `Gemini chwilowo nie odpowiada (HTTP ${response.status}). Spróbuj ponownie.`);
  }

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    return fail('gemini_invalid_json', 502, 'Gemini zwrócił odpowiedź w nieprawidłowym formacie.');
  }
  if (!isRecord(result) || !Array.isArray(result.candidates)) {
    return fail('gemini_invalid_response', 502, 'Usługa Gemini zwróciła nieprawidłową odpowiedź.');
  }
  const candidate = result.candidates[0];
  if (!isRecord(candidate) || !isRecord(candidate.content) || !Array.isArray(candidate.content.parts)) {
    return fail('gemini_no_candidate', 502, 'Gemini nie oszacował składników dania.');
  }
  const text = candidate.content.parts
    .filter((part): part is Record<string, unknown> => isRecord(part) && typeof part.text === 'string')
    .map((part) => part.text)
    .join('')
    .trim();
  if (!text) return fail('gemini_empty_text', 502, 'Gemini zwrócił pustą odpowiedź. Spróbuj ponownie.');

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return fail('gemini_invalid_item_json', 502, 'Gemini zwrócił nieprawidłowy format danych.');
  }
  const items = parseDietVisionItems(parsed);
  if (!items) return fail('gemini_invalid_items', 502, 'Gemini zwrócił nieprawidłowe dane składników.');
  if (attempts.length > 1) await record('gemini_fallback_succeeded', 200);
  return jsonResponse({ items }, 200);
}
