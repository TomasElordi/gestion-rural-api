import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtUser } from '../../../common/decorators/current-user.decorator';
import { GetFarmWeatherUseCase } from '../application/use-cases/get-farm-weather.use-case';
import type { FarmWeather } from '../domain/weather.types';

@ApiTags('Weather')
@ApiBearerAuth('access-token')
@Controller('farms/:farmId/weather')
export class WeatherController {
  constructor(private readonly getFarmWeatherUC: GetFarmWeatherUseCase) {}

  @Get()
  @ApiOperation({
    summary:
      'Clima del campo (Open-Meteo): actual, últimos 7 días y pronóstico de 7 días',
  })
  get(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentUser() user: JwtUser,
  ): Promise<FarmWeather> {
    return this.getFarmWeatherUC.execute(farmId, user.orgId!);
  }
}
