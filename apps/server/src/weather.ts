import type { WeatherView } from '@ckasa/core';

/** Open-Meteo: free, no key, and nothing about our users is sent, only the school's coordinates. */
export async function fetchWeather(lat: number, lon: number, now = Date.now()): Promise<WeatherView | null> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation&hourly=precipitation_probability&forecast_hours=6&timeformat=unixtime&timezone=Asia%2FTaipei`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return parseWeather(await res.json(), now);
  } catch {
    return null;
  }
}

export function parseWeather(raw: unknown, now: number): WeatherView | null {
  const r = raw as { current?: { temperature_2m?: number; precipitation?: number }; hourly?: { time?: number[]; precipitation_probability?: number[] } };
  const temp = r.current?.temperature_2m;
  const probs = r.hourly?.precipitation_probability ?? [];
  const times = r.hourly?.time ?? [];
  if (typeof temp !== 'number' || probs.length === 0) return null;
  const rainNow = (r.current?.precipitation ?? 0) >= 0.1;
  const next = probs.findIndex((p, i) => p >= 50 && (times[i] ?? 0) * 1000 > now);
  return {
    tempC: Math.round(temp), rainNow, rainChance: Math.max(...probs),
    rainAt: rainNow || next < 0 ? null : times[next]! * 1000, updatedAt: now,
  };
}
