import { Module } from '@nestjs/common';

import { RainfallRepository } from './domain/repositories/rainfall.repository';
import { PrismaRainfallRepository } from './infrastructure/repositories/prisma-rainfall.repository';
import { RainSummaryService } from './application/services/rain-summary.service';
import { ListRainGaugesUseCase } from './application/use-cases/list-rain-gauges.use-case';
import { CreateRainGaugeUseCase } from './application/use-cases/create-rain-gauge.use-case';
import { UpdateRainGaugeUseCase } from './application/use-cases/update-rain-gauge.use-case';
import { DeleteRainGaugeUseCase } from './application/use-cases/delete-rain-gauge.use-case';
import { ListRainRecordsUseCase } from './application/use-cases/list-rain-records.use-case';
import { CreateRainRecordUseCase } from './application/use-cases/create-rain-record.use-case';
import { UpdateRainRecordUseCase } from './application/use-cases/update-rain-record.use-case';
import { DeleteRainRecordUseCase } from './application/use-cases/delete-rain-record.use-case';
import { GetRainSummaryUseCase } from './application/use-cases/get-rain-summary.use-case';
import { RainGaugesController } from './presentation/rain-gauges.controller';
import { RainRecordsController } from './presentation/rain-records.controller';

@Module({
  controllers: [RainGaugesController, RainRecordsController],
  providers: [
    { provide: RainfallRepository, useClass: PrismaRainfallRepository },
    RainSummaryService,
    ListRainGaugesUseCase,
    CreateRainGaugeUseCase,
    UpdateRainGaugeUseCase,
    DeleteRainGaugeUseCase,
    ListRainRecordsUseCase,
    CreateRainRecordUseCase,
    UpdateRainRecordUseCase,
    DeleteRainRecordUseCase,
    GetRainSummaryUseCase,
  ],
})
export class RainfallModule {}
