import {
  Injectable,
  NotFoundException,
  ConflictException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';
import { GrazingEventRepository } from '../../domain/repositories/grazing-event.repository';
import { PaddockStatusRepository } from '../../../paddocks/domain/repositories/paddock-status.repository';
import { PRVCalculatorService } from '../../../paddocks/application/services/prv-calculator.service';
import { GrazingEventResponseDto } from '../../presentation/dto/grazing-event-response.dto';
import { ActivateGrazingEventDto } from '../../presentation/dto/activate-grazing-event.dto';
import { Decimal } from '@prisma/client/runtime/library';

@Injectable()
export class ActivateGrazingEventUseCase {
  constructor(
    private grazingEventRepository: GrazingEventRepository,
    private paddockStatusRepository: PaddockStatusRepository,
    private prvCalculator: PRVCalculatorService,
    private prisma: PrismaService,
  ) {}

  async execute(
    eventId: string,
    farmId: string,
    organizationId: string,
    dto?: ActivateGrazingEventDto,
  ): Promise<GrazingEventResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Validate event exists and belongs to farm/org
      const event = await tx.grazingEvent.findFirst({
        where: {
          id: eventId,
          farmId,
          farm: {
            organizationId,
            deletedAt: null,
          },
          deletedAt: null,
        },
        include: {
          paddock: true,
          herdGroup: true,
        },
      });

      if (!event) {
        throw new NotFoundException('Grazing event not found or access denied');
      }

      // 2. Validate current status is 'planned'
      if (event.status !== 'planned') {
        throw new ConflictException(
          `Cannot activate event with status '${event.status}'. Only 'planned' events can be activated.`,
        );
      }

      // 3. Validate paddock has area > 0
      const areaHa = event.paddock.areaHa?.toNumber() || 0;
      if (areaHa <= 0) {
        throw new UnprocessableEntityException(
          'Paddock area must be greater than 0 to activate grazing event',
        );
      }

      // 4. Validate no other active event exists for this paddock
      const activeEvents = await tx.grazingEvent.findMany({
        where: {
          paddockId: event.paddockId,
          status: 'active',
          deletedAt: null,
          id: { not: eventId },
        },
      });

      if (activeEvents.length > 0) {
        throw new ConflictException(
          `Paddock is already occupied by another active grazing event (ID: ${activeEvents[0].id})`,
        );
      }

      // 5. Calculate currentUgmPerHa
      const ugmSnapshot = event.ugmSnapshot?.toNumber() || 0;
      const currentUgmPerHa = this.prvCalculator.calculateCurrentUgmPerHa(
        ugmSnapshot,
        areaHa,
      );

      // 6. Determine startAt (use provided or current time)
      const startAt = dto?.startAt ? new Date(dto.startAt) : new Date();

      // 7. Update event to active
      const updatedEvent = await tx.grazingEvent.update({
        where: { id: eventId },
        data: {
          status: 'active',
          startAt,
          endAt: null,
        },
        include: {
          paddock: true,
          herdGroup: true,
          farm: true,
        },
      });

      // 8. Upsert PaddockStatus
      await tx.paddockStatus.upsert({
        where: { paddockId: event.paddockId },
        create: {
          paddockId: event.paddockId,
          isOccupied: true,
          activeEventId: eventId,
          currentUgmPerHa: new Decimal(currentUgmPerHa),
        },
        update: {
          isOccupied: true,
          activeEventId: eventId,
          currentUgmPerHa: new Decimal(currentUgmPerHa),
        },
      });

      // 9. Return response
      return {
        id: updatedEvent.id,
        farmId: updatedEvent.farmId,
        herdGroupId: updatedEvent.herdGroupId,
        paddockId: updatedEvent.paddockId,
        status: updatedEvent.status as any,
        startAt: updatedEvent.startAt,
        endAt: updatedEvent.endAt,
        ugmSnapshot: updatedEvent.ugmSnapshot?.toNumber() || null,
        notes: updatedEvent.notes,
        createdAt: updatedEvent.createdAt,
        updatedAt: updatedEvent.updatedAt,
      };
    });
  }
}
