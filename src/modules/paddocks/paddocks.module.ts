import { Module } from '@nestjs/common';
import { PaddocksController } from './presentation/paddocks.controller';
import { PaddockRepository } from './domain/repositories/paddock.repository';
import { PaddockStatusRepository } from './domain/repositories/paddock-status.repository';
import { PrismaPaddockRepository } from './infrastructure/repositories/prisma-paddock.repository';
import { PrismaPaddockStatusRepository } from './infrastructure/repositories/prisma-paddock-status.repository';
import { PRVCalculatorService } from './application/services/prv-calculator.service';
import { CreatePaddockUseCase } from './application/use-cases/create-paddock.use-case';
import { ListPaddocksUseCase } from './application/use-cases/list-paddocks.use-case';
import { GetPaddockUseCase } from './application/use-cases/get-paddock.use-case';
import { UpdatePaddockUseCase } from './application/use-cases/update-paddock.use-case';
import { DeletePaddockUseCase } from './application/use-cases/delete-paddock.use-case';

@Module({
  controllers: [PaddocksController],
  providers: [
    {
      provide: PaddockRepository,
      useClass: PrismaPaddockRepository,
    },
    {
      provide: PaddockStatusRepository,
      useClass: PrismaPaddockStatusRepository,
    },
    PRVCalculatorService,
    CreatePaddockUseCase,
    ListPaddocksUseCase,
    GetPaddockUseCase,
    UpdatePaddockUseCase,
    DeletePaddockUseCase,
  ],
  exports: [PaddockRepository, PaddockStatusRepository, PRVCalculatorService],
})
export class PaddocksModule {}
