import { Module } from '@nestjs/common';

import { FarmLocationRepository } from './domain/farm-location.repository';
import { WeatherProvider } from './domain/weather.provider';
import { PrismaFarmLocationRepository } from './infrastructure/prisma-farm-location.repository';
import { OpenMeteoWeatherProvider } from './infrastructure/open-meteo.provider';
import { GetFarmWeatherUseCase } from './application/use-cases/get-farm-weather.use-case';
import { WeatherController } from './presentation/weather.controller';

@Module({
  controllers: [WeatherController],
  providers: [
    { provide: FarmLocationRepository, useClass: PrismaFarmLocationRepository },
    { provide: WeatherProvider, useClass: OpenMeteoWeatherProvider },
    GetFarmWeatherUseCase,
  ],
})
export class WeatherModule {}
