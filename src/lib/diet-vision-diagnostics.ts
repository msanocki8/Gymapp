type DietVisionFailure = {
  user_id: string;
  code: string;
  http_status: number;
  elapsed_ms: number;
  description_length: number;
  image_length: number;
  image_type: string | null;
  attempts: string[];
};

export async function recordDietVisionFailure(failure: DietVisionFailure) {
  const projectUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const event = { ...failure, deployment: process.env.VERCEL_DEPLOYMENT_ID ?? null };

  if (projectUrl && key) {
    try {
      const response = await fetch(`${projectUrl.replace(/\/+$/, '')}/rest/v1/diet_vision_failures`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(event),
        signal: AbortSignal.timeout(1_000),
      });
      if (response.ok) return;
      console.warn('Diet vision diagnostic storage rejected event', { status: response.status });
    } catch {
      console.warn('Diet vision diagnostic storage unavailable');
    }
  }

  console.warn('Diet vision failure', event);
}
