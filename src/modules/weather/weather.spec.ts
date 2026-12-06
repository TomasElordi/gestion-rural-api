import { ServiceUnavailableException } from '@nestjs/common';

import {
  OpenMeteoWeatherProvider,
  parseOpenMeteo,
} from './infrastructure/open-meteo.provider';
import { GetFarmWeatherUseCase } from './application/use-cases/get-farm-weather.use-case';
import type { FarmLocationRepository } from './domain/farm-location.repository';
import type { WeatherProvider } from './domain/weather.provider';

const sample = {
  timezone: 'America/Argentina/Buenos_Aires',
  current: {
    time: '2026-12-06T15:00',
    temperature_2m: 28.4,
    relative_humidity_2m: 55,
    precipitation: 0,
    wind_speed_10m: 12.1,
    weather_code: 2,
  },
  daily: {
    time: ['2026-12-05', '2026-12-06', '2026-12-07'],
    precipitation_sum: [12.5, 0, 30.2],
    precipitation_probability_max: [80, 5, 90],
    temperature_2m_max: [25, 30, 22],
    temperature_2m_min: [14, 16, 13],
    et0_fao_evapotranspiration: [4.1, 6.2, 3],
    weather_code: [63, 2, 95],
  },
};

describe('parseOpenMeteo', () => {
  it('separa días pasados de pronóstico y traduce el código', () => {
    const f = parseOpenMeteo(sample);
    expect(f.days.map((d) => d.isForecast)).toEqual([false, true, true]);
    expect(f.days[2].description).toBe('Tormenta');
    expect(f.current?.temperatureC).toBe(28.4);
    expect(f.current?.description).toBe('Parcialmente nublado');
  });

  it('tolera respuestas incompletas', () => {
    const f = parseOpenMeteo({});
    expect(f.days).toEqual([]);
    expect(f.current).toBeNull();
  });
});

describe('OpenMeteoWeatherProvider', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('cachea por ubicación redondeada', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue({ ok: true, json: () => Promise.resolve(sample) });
    global.fetch = fetchMock;
    const p = new OpenMeteoWeatherProvider();
    await p.getForecast(-36.1234, -60.5678);
    await p.getForecast(-36.1201, -60.5711);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0] as [string])[0]).toContain(
      'latitude=-36.12&longitude=-60.57',
    );
  });

  it('si Open-Meteo falla sin caché devuelve 503', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500 });
    await expect(
      new OpenMeteoWeatherProvider().getForecast(-36, -60),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('GetFarmWeatherUseCase', () => {
  const provider = {
    getForecast: jest.fn().mockResolvedValue(parseOpenMeteo(sample)),
  } as unknown as WeatherProvider;

  it('sin ubicación devuelve un aviso en vez de fallar', async () => {
    const repo = {
      getFarmLocation: jest.fn().mockResolvedValue(null),
    } as unknown as FarmLocationRepository;
    const out = await new GetFarmWeatherUseCase(repo, provider).execute(
      'f',
      'o',
    );
    expect(out.location).toBeNull();
    expect(out.message).toContain('ubicación');
  });

  it('suma lluvia pasada y pronosticada', async () => {
    const repo = {
      getFarmLocation: jest
        .fn()
        .mockResolvedValue({ latitude: -36, longitude: -60, source: 'farm' }),
    } as unknown as FarmLocationRepository;
    const out = await new GetFarmWeatherUseCase(repo, provider).execute(
      'f',
      'o',
    );
    expect(out.totals).toEqual({ past7DaysMm: 12.5, next7DaysMm: 30.2 });
  });
});
