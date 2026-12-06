import { Injectable, NotFoundException } from '@nestjs/common';

import { FarmLocationRepository } from '../../domain/farm-location.repository';
import { WeatherProvider } from '../../domain/weather.provider';
import { FarmWeather, WeatherDay } from '../../domain/weather.types';

const sumMm = (days: WeatherDay[]): number | null => {
  const values = days
    .map((d) => d.precipitationMm)
    .filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) * 10) / 10;
};

export const NO_LOCATION_MESSAGE =
  'El campo no tiene ubicación. Cargá la ubicación del campo o dibujá un potrero para ver el clima.';

@Injectable()
export class GetFarmWeatherUseCase {
  constructor(
    private readonly locations: FarmLocationRepository,
    private readonly provider: WeatherProvider,
  ) {}

  async execute(farmId: string, organizationId: string): Promise<FarmWeather> {
    const location = await this.locations.getFarmLocation(
      farmId,
      organizationId,
    );
    if (location === undefined) {
      throw new NotFoundException('Farm not found or access denied');
    }
    if (location === null) {
      return {
        location: null,
        timezone: null,
        current: null,
        days: [],
        totals: { past7DaysMm: null, next7DaysMm: null },
        message: NO_LOCATION_MESSAGE,
      };
    }

    const forecast = await this.provider.getForecast(
      location.latitude,
      location.longitude,
    );
    const past = forecast.days.filter((d) => !d.isForecast);
    const next = forecast.days.filter((d) => d.isForecast);

    return {
      location,
      timezone: forecast.timezone,
      current: forecast.current,
      days: forecast.days,
      totals: { past7DaysMm: sumMm(past), next7DaysMm: sumMm(next) },
      message: null,
    };
  }
}
