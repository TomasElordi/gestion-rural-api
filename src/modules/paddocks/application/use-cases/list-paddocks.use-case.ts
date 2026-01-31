import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';

import { PaddockRepository } from '../../domain/repositories/paddock.repository';
import { PaddockStatusRepository } from '../../domain/repositories/paddock-status.repository';
import { PRVCalculatorService } from '../services/prv-calculator.service';
import { PaddockResponseDto } from '../../presentation/dto/paddock-response.dto';

@Injectable()
export class ListPaddocksUseCase {
  constructor(
    private paddockRepository: PaddockRepository,
    private paddockStatusRepository: PaddockStatusRepository,
    private prvCalculator: PRVCalculatorService,
    private prisma: PrismaService,
  ) {}

  async execute(
    farmId: string,
    organizationId: string,
  ): Promise<PaddockResponseDto[]> {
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

    const paddocks = await this.paddockRepository.findAllByFarmId(farmId);

    // Get all paddock IDs
    const paddockIds = paddocks.map((p) => p.id);

    // Get PaddockStatus for all paddocks
    const paddockStatuses =
      await this.paddockStatusRepository.findByPaddockIds(paddockIds);

    // Create a map for quick lookup
    const statusMap = new Map(
      paddockStatuses.map((s) => [s.paddockId, s]),
    );

    // If some paddocks don't have status, calculate from grazing events
    const paddocksWithoutStatus = paddockIds.filter(
      (id) => !statusMap.has(id),
    );

    if (paddocksWithoutStatus.length > 0) {
      // Fetch last grazed dates from grazing events for paddocks without status
      const lastGrazedEvents = await this.prisma.grazingEvent.findMany({
        where: {
          paddockId: { in: paddocksWithoutStatus },
          status: 'done',
          deletedAt: null,
        },
        orderBy: {
          endAt: 'desc',
        },
        distinct: ['paddockId'],
        select: {
          paddockId: true,
          endAt: true,
        },
      });

      // Add to status map
      for (const event of lastGrazedEvents) {
        statusMap.set(event.paddockId, {
          paddockId: event.paddockId,
          isOccupied: false,
          activeEventId: null,
          lastGrazedAt: event.endAt,
          currentUgmPerHa: null,
          updatedAt: new Date(),
        });
      }
    }

    // Add PRV metrics to each paddock
    return paddocks.map((paddock) => {
      const status = statusMap.get(paddock.id);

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
    });
  }
}
