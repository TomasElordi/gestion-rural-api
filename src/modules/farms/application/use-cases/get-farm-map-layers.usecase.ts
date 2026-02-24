import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';

import { PaddockRepository } from '../../../paddocks/domain/repositories/paddock.repository';
import { PaddockStatusRepository } from '../../../paddocks/domain/repositories/paddock-status.repository';
import { PRVCalculatorService } from '../../../paddocks/application/services/prv-calculator.service';
import { WaterPointRepository } from '../../../water-points/domain/repositories/water-point.repository';
import { HerdGroupRepository } from '../../../herd-groups/domain/repositories/herd-group.repository';
import { GrazingEventRepository } from '../../../grazing-events/domain/repositories/grazing-event.repository';
import { GrazingEventStatus } from '../../../grazing-events/presentation/dto/update-grazing-event.dto';
import { FarmMapLayersResponseDto } from '../../presentation/dto/farm-map-layers-response.dto';
import { PaddockResponseDto } from '../../../paddocks/presentation/dto/paddock-response.dto';

@Injectable()
export class GetFarmMapLayersUseCase {
  constructor(
    private prisma: PrismaService,
    private paddockRepository: PaddockRepository,
    private paddockStatusRepository: PaddockStatusRepository,
    private prvCalculator: PRVCalculatorService,
    private waterPointRepository: WaterPointRepository,
    private herdGroupRepository: HerdGroupRepository,
    private grazingEventRepository: GrazingEventRepository,
  ) {}

  async execute(
    farmId: string,
    organizationId: string,
  ): Promise<FarmMapLayersResponseDto> {
    // Verify farm exists and belongs to user's organization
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

    // Fetch all map layers in parallel
    const [basicPaddocks, waterPoints, herdGroups, grazingEvents] =
      await Promise.all([
        this.paddockRepository.findAllByFarmId(farmId),
        this.waterPointRepository.findAllByFarmId(farmId),
        this.herdGroupRepository.findAllByFarmId(farmId),
        this.grazingEventRepository.findAllByFarmId(farmId, {
          status: GrazingEventStatus.ACTIVE,
        }),
      ]);

    // Get paddock statuses and add PRV metrics
    const paddockIds = basicPaddocks.map((p) => p.id);
    const paddockStatuses =
      await this.paddockStatusRepository.findByPaddockIds(paddockIds);
    const statusMap = new Map(paddockStatuses.map((s) => [s.paddockId, s]));

    const paddocks: PaddockResponseDto[] = basicPaddocks.map((paddock) => {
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

    return {
      paddocks,
      waterPoints,
      herdGroups,
      grazingEvents,
    };
  }
}
