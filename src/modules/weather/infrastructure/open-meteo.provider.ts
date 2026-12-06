import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

import { WeatherProvider } from '../domain/weather.provider';
import { WeatherDay, WeatherForecast } from '../domain/weather.types';
import { describeWeatherCode } from './weather-codes';

const BASE_URL = 'https://api.open-meteo.com/v1/forecast';
const CACHE_TTL_MS = 30 * 60 * 1000;
const TIMEOUT_MS = 8000;
const MAX_CACHE_ENTRIES = 500;

const DAILY = [
  'precipitation_sum',
  'precipitation_probability_max',
  'temperature_2m_max',
  'temperature_2m_min',
  'et0_fao_evapotranspiration',
  'weather_code',
] as const;

const CURRENT = [
  'temperature_2m',
  'relative_humidity_2m',
  'precipitation',
  'wind_speed_10m',
  'weather_code',
] as const;

type Series = (number | null)[] | undefined;

export type OpenMeteoResponse = {
  timezone?: string;
  current?: Record<string, number | string | null | undefined>;
  daily?: { time?: string[] } & Record<string, Series | string[]>;
};

const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

/**
 * Open-Meteo: gratis, sin API key, uso no comercial.
 * https://open-meteo.com/en/docs
 */
@Injectable()
export class OpenMeteoWeatherProvider implements WeatherProvider {
  private readonly logger = new Logger(OpenMeteoWeatherProvider.name);
  private readonly cache = new Map<
    string,
    { expiresAt: number; value: WeatherForecast }
  >();

  async getForecast(latitude: number, longitude: number) {
    // ~1 km de precisión alcanza y permite compartir caché entre campos vecinos.
    const lat = latitude.toFixed(2);
    const lng = longitude.toFixed(2);
    const key = `${lat},${lng}`;

    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const url =
      `${BASE_URL}?latitude=${lat}&longitude=${lng}` +
      `&daily=${DAILY.join(',')}&current=${CURRENT.join(',')}` +
      `&timezone=auto&past_days=7&forecast_days=7&wind_speed_unit=kmh`;

    let body: OpenMeteoResponse;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      body = (await res.json()) as OpenMeteoResponse;
    } catch (error) {
      this.logger.warn(`Open-Meteo falló para ${key}: ${String(error)}`);
      if (cached) return cached.value; // mejor algo viejo que nada
      throw new ServiceUnavailableException(
        'No se pudo obtener el pronóstico. Probá de nuevo en un rato.',
      );
    }

    const value = parseOpenMeteo(body);
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldest = this.cache.keys().next().value as string | undefined;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
    return value;
  }
}

export function parseOpenMeteo(body: OpenMeteoResponse): WeatherForecast {
  const daily = body.daily ?? {};
  const times = daily.time ?? [];
  const col = (name: (typeof DAILY)[number], i: number) =>
    num((daily[name] as Series)?.[i]);

  const current = body.current;
  const currentTime = typeof current?.time === 'string' ? current.time : null;
  const today = currentTime ? currentTime.slice(0, 10) : null;

  const days: WeatherDay[] = times.map((date, i) => {
    const code = col('weather_code', i);
    return {
      date,
      isForecast: today ? date >= today : true,
      precipitationMm: col('precipitation_sum', i),
      precipitationProbability: col('precipitation_probability_max', i),
      tempMaxC: col('temperature_2m_max', i),
      tempMinC: col('temperature_2m_min', i),
      et0Mm: col('et0_fao_evapotranspiration', i),
      weatherCode: code,
      description: describeWeatherCode(code),
    };
  });

  return {
    timezone: body.timezone ?? 'GMT',
    current:
      current && currentTime
        ? {
            time: currentTime,
            temperatureC: num(current.temperature_2m),
            relativeHumidity: num(current.relative_humidity_2m),
            precipitationMm: num(current.precipitation),
            windSpeedKmh: num(current.wind_speed_10m),
            weatherCode: num(current.weather_code),
            description: describeWeatherCode(num(current.weather_code)),
          }
        : null,
    days,
  };
}
