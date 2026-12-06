import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';
import { GrazingEventRepository } from '../../domain/repositories/grazing-event.repository';
import { PaddockStatusRepository } from '../../../paddocks/domain/repositories/paddock-status.repository';
import { PRVCalculatorService } from '../../../paddocks/application/services/prv-calculator.service';
import { GrazingEventResponseDto } from '../../presentation/dto/grazing-event-response.dto';
import { FinishGrazingEventDto } from '../../presentation/dto/finish-grazing-event.dto';

/** Tolerance for client clocks slightly ahead of the server */
const FUTURE_END_TOLERANCE_MS = 5 * 60 * 1000;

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
    dto?: FinishGrazingEventDto,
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
      const now = new Date();
      const endAt = dto?.endAt ? new Date(dto.endAt) : now;
      if (endAt <= event.startAt) {
        throw new BadRequestException('End date must be after start date');
      }
      if (endAt.getTime() > now.getTime() + FUTURE_END_TOLERANCE_MS) {
        throw new BadRequestException('End date cannot be in the future');
      }
      const { durationHours, durationDays } =
        this.prvCalculator.calculateDuration(event.startAt, endAt);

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
      return GrazingEventResponseDto.fromPrisma(updatedEvent);
    });
  }
}
