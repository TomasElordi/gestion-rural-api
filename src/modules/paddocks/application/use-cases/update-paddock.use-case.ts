import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';

import { PaddockRepository } from '../../domain/repositories/paddock.repository';
import { PaddockStatusRepository } from '../../domain/repositories/paddock-status.repository';
import { PRVCalculatorService } from '../services/prv-calculator.service';
import { UpdatePaddockDto } from '../../presentation/dto/update-paddock.dto';
import { PaddockResponseDto } from '../../presentation/dto/paddock-response.dto';

@Injectable()
export class UpdatePaddockUseCase {
  constructor(
    private paddockRepository: PaddockRepository,
    private paddockStatusRepository: PaddockStatusRepository,
    private prvCalculator: PRVCalculatorService,
    private prisma: PrismaService,
  ) {}

  async execute(
    paddockId: string,
    farmId: string,
    organizationId: string,
    dto: UpdatePaddockDto,
  ): Promise<PaddockResponseDto> {
    const farm = await this.prisma.farm.findFirst({
      where: {
        id: farmId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!farm) {
      throw new NotFoundException('Farm not found or access denied');
    }

    const paddock = await this.paddockRepository.update(paddockId, farmId, dto);

    // Get paddock status to calculate PRV
    const status =
      await this.paddockStatusRepository.findByPaddockId(paddockId);

    const prv = status
      ? this.prvCalculator.calculatePRVMetrics(
          status.isOccupied,
          status.activeEventId,
          status.lastGrazedAt,
          status.currentUgmPerHa,
        )
      : this.prvCalculator.calculatePRVMetrics(false, null, null, null);

    return {
      ...paddock,
      prv,
    };
  }
}
