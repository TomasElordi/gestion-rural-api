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
      const oldStatus = currentEvent.status as GrazingEventStatus;
      const newStatus = dto.status || oldStatus;

      // Closing an event without an end date: it ends now, so the rest
      // report and lastGrazedAt have a date to work with
      const closesNow =
        newStatus === GrazingEventStatus.DONE &&
        oldStatus !== GrazingEventStatus.DONE &&
        !dto.endAt &&
        !currentEvent.endAt;
      const newEndAt = dto.endAt
        ? new Date(dto.endAt)
        : closesNow
          ? new Date()
          : currentEvent.endAt;

      if (newEndAt) {
        this.rulesService.validateDateConsistency(newStartAt, newEndAt);
      }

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
          endAt: dto.endAt || closesNow ? newEndAt : undefined,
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

      // 8. Moving the end date of a finished event moves the paddock's last
      // grazing date too (e.g. the date corrected after /finish)
      if (
        oldStatus === GrazingEventStatus.DONE &&
        newStatus === GrazingEventStatus.DONE &&
        dto.endAt
      ) {
        await this.refreshLastGrazedAt(tx, updatedEvent.paddockId);
      }

      // 9. Return response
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

    // Transitioning FROM active TO done: free the paddock, record last grazing
    if (
      oldStatus === GrazingEventStatus.ACTIVE &&
      newStatus === GrazingEventStatus.DONE
    ) {
      await tx.paddockStatus.upsert({
        where: { paddockId: event.paddockId },
        create: {
          paddockId: event.paddockId,
          isOccupied: false,
          activeEventId: null,
          lastGrazedAt: event.endAt,
          currentUgmPerHa: null,
        },
        update: {
          isOccupied: false,
          activeEventId: null,
          lastGrazedAt: event.endAt,
          currentUgmPerHa: null,
        },
      });
    }

    // Transitioning FROM active TO canceled: free the paddock but keep the
    // last grazing date of the previous (real) grazing
    if (
      oldStatus === GrazingEventStatus.ACTIVE &&
      newStatus === GrazingEventStatus.CANCELED
    ) {
      await tx.paddockStatus.upsert({
        where: { paddockId: event.paddockId },
        create: {
          paddockId: event.paddockId,
          isOccupied: false,
          activeEventId: null,
          lastGrazedAt: await this.findLastGrazedAt(tx, event.paddockId),
          currentUgmPerHa: null,
        },
        update: {
          isOccupied: false,
          activeEventId: null,
          currentUgmPerHa: null,
        },
      });
    }
  }

  private async findLastGrazedAt(
    tx: Prisma.TransactionClient,
    paddockId: string,
  ): Promise<Date | null> {
    const lastDone = await tx.grazingEvent.findFirst({
      where: {
        paddockId,
        status: GrazingEventStatus.DONE,
        deletedAt: null,
        endAt: { not: null },
      },
      orderBy: { endAt: 'desc' },
      select: { endAt: true },
    });
    return lastDone?.endAt ?? null;
  }

  private async refreshLastGrazedAt(
    tx: Prisma.TransactionClient,
    paddockId: string,
  ): Promise<void> {
    const lastGrazedAt = await this.findLastGrazedAt(tx, paddockId);
    await tx.paddockStatus.upsert({
      where: { paddockId },
      create: {
        paddockId,
        isOccupied: false,
        activeEventId: null,
        lastGrazedAt,
        currentUgmPerHa: null,
      },
      update: { lastGrazedAt },
    });
  }
}
