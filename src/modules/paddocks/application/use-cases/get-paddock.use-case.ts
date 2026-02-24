import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';

import { PaddockRepository } from '../../domain/repositories/paddock.repository';
import { PaddockStatusRepository } from '../../domain/repositories/paddock-status.repository';
import { PRVCalculatorService } from '../services/prv-calculator.service';
import { PaddockDetailResponseDto } from '../../presentation/dto/paddock-response.dto';

@Injectable()
export class GetPaddockUseCase {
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
  ): Promise<PaddockDetailResponseDto> {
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

    const paddock = await this.paddockRepository.findById(paddockId, farmId);

    if (!paddock) {
      throw new NotFoundException('Paddock not found');
    }

    // Get PaddockStatus
    let status = await this.paddockStatusRepository.findByPaddockId(paddockId);

    // If no status exists, try to get last grazed event
    if (!status) {
      const lastGrazedEvent = await this.prisma.grazingEvent.findFirst({
        where: {
          paddockId,
          status: 'done',
          deletedAt: null,
        },
        orderBy: {
          endAt: 'desc',
        },
        select: {
          endAt: true,
        },
      });

      if (lastGrazedEvent) {
        status = {
          paddockId,
          isOccupied: false,
          activeEventId: null,
          lastGrazedAt: lastGrazedEvent.endAt,
          currentUgmPerHa: null,
          updatedAt: new Date(),
        };
      }
    }

    // Calculate PRV metrics
    const prv = status
      ? this.prvCalculator.calculatePRVMetrics(
          status.isOccupied,
          status.activeEventId,
          status.lastGrazedAt,
          status.currentUgmPerHa,
        )
      : this.prvCalculator.calculatePRVMetrics(false, null, null, null);

    // If occupied, get active event details
    let activeEvent: {
      id: string;
      startAt: Date;
      herdGroupId: string;
      ugmSnapshot: number;
    } | null = null;
    if (status?.activeEventId) {
      const event = await this.prisma.grazingEvent.findUnique({
        where: { id: status.activeEventId },
        select: {
          id: true,
          startAt: true,
          herdGroupId: true,
          ugmSnapshot: true,
        },
      });

      if (event) {
        activeEvent = {
          id: event.id,
          startAt: event.startAt,
          herdGroupId: event.herdGroupId,
          ugmSnapshot: event.ugmSnapshot?.toNumber() || 0,
        };
      }
    }

    return {
      ...paddock,
      prv,
      activeEvent,
    };
  }
}
