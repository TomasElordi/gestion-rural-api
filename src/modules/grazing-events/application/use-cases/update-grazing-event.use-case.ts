import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';

import { GrazingEventRepository } from '../../domain/repositories/grazing-event.repository';
import { PaddockStatusRepository } from '../../../paddocks/domain/repositories/paddock-status.repository';
import { PRVCalculatorService } from '../../../paddocks/application/services/prv-calculator.service';
import { UpdateGrazingEventDto } from '../../presentation/dto/update-grazing-event.dto';
import { GrazingEventResponseDto } from '../../presentation/dto/grazing-event-response.dto';
import { GrazingEventRulesService } from '../services/grazing-event-rules.service';
import { GrazingEventStatus } from '../../presentation/dto/update-grazing-event.dto';
import { Prisma } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/client';

type GrazingEventWithPaddock = Prisma.GrazingEventGetPayload<{
  include: { paddock: true };
}>;

@Injectable()
export class UpdateGrazingEventUseCase {
  constructor(
    private grazingEventRepository: GrazingEventRepository,
    private paddockStatusRepository: PaddockStatusRepository,
    private prvCalculator: PRVCalculatorService,
    private prisma: PrismaService,
    private rulesService: GrazingEventRulesService,
  ) {}

  async execute(
    id: string,
    farmId: string,
    organizationId: string,
    dto: UpdateGrazingEventDto,
  ): Promise<GrazingEventResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Validate that the farm exists and belongs to the user's organization
      const farm = await tx.farm.findFirst({
        where: {
          id: farmId,
          organizationId,
          deletedAt: null,
        },
      });

      if (!farm) {
        throw new NotFoundException('Farm not found or access denied');
      }

      // 2. Get current grazing event with paddock info
      const currentEvent = await tx.grazingEvent.findFirst({
        where: {
          id,
          farmId,
          deletedAt: null,
        },
        include: {
          paddock: true,
        },
      });

      if (!currentEvent) {
        throw new NotFoundException('Grazing event not found');
      }

      // 3. Validate date consistency if dates are being updated
      const newStartAt = dto.startAt
        ? new Date(dto.startAt)
        : currentEvent.startAt;
      const newEndAt = dto.endAt ? new Date(dto.endAt) : currentEvent.endAt;

      if (newEndAt) {
        this.rulesService.validateDateConsistency(newStartAt, newEndAt);
      }

      // 4. Determine new status
      const oldStatus = currentEvent.status as GrazingEventStatus;
      const newStatus = dto.status || oldStatus;

      // 5. If changing status to active, validate resource availability
      if (
        newStatus === GrazingEventStatus.ACTIVE &&
        oldStatus !== GrazingEventStatus.ACTIVE
      ) {
        await this.rulesService.validateActivation(
          id,
          currentEvent.herdGroupId,
          currentEvent.paddockId,
        );

        // Validate paddock has area > 0
        const areaHa = currentEvent.paddock.areaHa?.toNumber() || 0;
        if (areaHa <= 0) {
          throw new UnprocessableEntityException(
            'Paddock area must be greater than 0 to activate grazing event',
          );
        }
      }

      // 6. Update the grazing event
      const updatedEvent = await tx.grazingEvent.update({
        where: { id },
        data: {
          status: dto.status,
          startAt: dto.startAt ? new Date(dto.startAt) : undefined,
          endAt: dto.endAt ? new Date(dto.endAt) : undefined,
          notes: dto.notes,
        },
        include: {
          paddock: true,
          herdGroup: true,
          farm: true,
        },
      });

      // 7. Update PaddockStatus based on new status
      await this.syncPaddockStatus(tx, updatedEvent, oldStatus, newStatus);

      // 8. Return response
      return GrazingEventResponseDto.fromPrisma(updatedEvent);
    });
  }

  private async syncPaddockStatus(
    tx: Prisma.TransactionClient,
    event: GrazingEventWithPaddock,
    oldStatus: GrazingEventStatus,
    newStatus: GrazingEventStatus,
  ): Promise<void> {
    // Transitioning TO active
    if (
      newStatus === GrazingEventStatus.ACTIVE &&
      oldStatus !== GrazingEventStatus.ACTIVE
    ) {
      const areaHa = event.paddock.areaHa?.toNumber() || 0;
      const ugmSnapshot = event.ugmSnapshot?.toNumber() || 0;
      const currentUgmPerHa = this.prvCalculator.calculateCurrentUgmPerHa(
        ugmSnapshot,
        areaHa,
      );

      await tx.paddockStatus.upsert({
        where: { paddockId: event.paddockId },
        create: {
          paddockId: event.paddockId,
          isOccupied: true,
          activeEventId: event.id,
          currentUgmPerHa: new Decimal(currentUgmPerHa),
        },
        update: {
          isOccupied: true,
          activeEventId: event.id,
          currentUgmPerHa: new Decimal(currentUgmPerHa),
        },
      });
    }

    // Transitioning FROM active TO done/canceled
    if (
      oldStatus === GrazingEventStatus.ACTIVE &&
      (newStatus === GrazingEventStatus.DONE ||
        newStatus === GrazingEventStatus.CANCELED)
    ) {
      await tx.paddockStatus.upsert({
        where: { paddockId: event.paddockId },
        create: {
          paddockId: event.paddockId,
          isOccupied: false,
          activeEventId: null,
          lastGrazedAt:
            newStatus === GrazingEventStatus.DONE ? event.endAt : null,
          currentUgmPerHa: null,
        },
        update: {
          isOccupied: false,
          activeEventId: null,
          lastGrazedAt:
            newStatus === GrazingEventStatus.DONE ? event.endAt : null,
          currentUgmPerHa: null,
        },
      });
    }
  }
}
