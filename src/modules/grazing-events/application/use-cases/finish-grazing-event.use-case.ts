import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';
import { GrazingEventRepository } from '../../domain/repositories/grazing-event.repository';
import { PaddockStatusRepository } from '../../../paddocks/domain/repositories/paddock-status.repository';
import { PRVCalculatorService } from '../../../paddocks/application/services/prv-calculator.service';
import { GrazingEventResponseDto } from '../../presentation/dto/grazing-event-response.dto';
import { Decimal } from '@prisma/client/runtime/library';

@Injectable()
export class FinishGrazingEventUseCase {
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

      // 2. Validate current status is 'active'
      if (event.status !== 'active') {
        throw new ConflictException(
          `Cannot finish event with status '${event.status}'. Only 'active' events can be finished.`,
        );
      }

      // 3. Calculate endAt and duration
      const endAt = new Date();
      const { durationHours, durationDays } = this.prvCalculator.calculateDuration(
        event.startAt,
        endAt,
      );

      // 4. Update event to done with duration
      const updatedEvent = await tx.grazingEvent.update({
        where: { id: eventId },
        data: {
          status: 'done',
          endAt,
          notes: event.notes
            ? `${event.notes}\n\nDuración: ${durationDays} días (${durationHours} horas)`
            : `Duración: ${durationDays} días (${durationHours} horas)`,
        },
        include: {
          paddock: true,
          herdGroup: true,
          farm: true,
        },
      });

      // 5. Update PaddockStatus
      await tx.paddockStatus.upsert({
        where: { paddockId: event.paddockId },
        create: {
          paddockId: event.paddockId,
          isOccupied: false,
          activeEventId: null,
          lastGrazedAt: endAt,
          currentUgmPerHa: null,
        },
        update: {
          isOccupied: false,
          activeEventId: null,
          lastGrazedAt: endAt,
          currentUgmPerHa: null,
        },
      });

      // 6. Return response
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
