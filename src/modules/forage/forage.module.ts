import { Module } from '@nestjs/common';

import { ForageRepository } from './domain/repositories/forage.repository';
import { PrismaForageRepository } from './infrastructure/repositories/prisma-forage.repository';
import { ListMeasurementsUseCase } from './application/use-cases/list-measurements.use-case';
import { CreateMeasurementUseCase } from './application/use-cases/create-measurement.use-case';
import { SaveMeasurementBatchUseCase } from './application/use-cases/save-measurement-batch.use-case';
import { UpdateMeasurementUseCase } from './application/use-cases/update-measurement.use-case';
import { DeleteMeasurementUseCase } from './application/use-cases/delete-measurement.use-case';
import { GetForageBalanceUseCase } from './application/use-cases/get-forage-balance.use-case';
import {
  GetForageSettingsUseCase,
  UpdateForageSettingsUseCase,
} from './application/use-cases/forage-settings.use-cases';
import { PastureMeasurementsController } from './presentation/pasture-measurements.controller';
import { ForageBalanceController } from './presentation/forage-balance.controller';

/** Balance forrajero: mediciones de pasto y días de pastoreo por potrero. */
@Module({
  controllers: [PastureMeasurementsController, ForageBalanceController],
  providers: [
    { provide: ForageRepository, useClass: PrismaForageRepository },
    ListMeasurementsUseCase,
    CreateMeasurementUseCase,
    SaveMeasurementBatchUseCase,
    UpdateMeasurementUseCase,
    DeleteMeasurementUseCase,
    GetForageBalanceUseCase,
    GetForageSettingsUseCase,
    UpdateForageSettingsUseCase,
  ],
})
export class ForageModule {}
