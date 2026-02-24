import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';

import { GrazingEventRepository } from '../../domain/repositories/grazing-event.repository';
import { PaddockStatusRepository } from '../../../paddocks/domain/repositories/paddock-status.repository';
import { PRVCalculatorService } from '../../../paddocks/application/services/prv-calculator.service';
import { CreateGrazingEventDto } from '../../presentation/dto/create-grazing-event.dto';
import { GrazingEventResponseDto } from '../../presentation/dto/grazing-event-response.dto';
import { GrazingEventRulesService } from '../services/grazing-event-rules.service';
import { GrazingEventStatus } from '../../presentation/dto/update-grazing-event.dto';
import { Decimal } from '@prisma/client/runtime/client';

@Injectable()
export class CreateGrazingEventUseCase {
  constructor(
    private grazingEventRepository: GrazingEventRepository,
    private paddockStatusRepository: PaddockStatusRepository,
    private prvCalculator: PRVCalculatorService,
    private prisma: PrismaService,
    private rulesService: GrazingEventRulesService,
  ) {}

  async execute(
    farmId: string,
    organizationId: string,
    dto: CreateGrazingEventDto,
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

      // 2. Validate that paddock exists and belongs to the farm
      const paddock = await tx.paddock.findFirst({
        where: {
          id: dto.paddockId,
          farmId,
          deletedAt: null,
        },
      });

      if (!paddock) {
        throw new BadRequestException(
          'Paddock not found or does not belong to this farm',
        );
      }

      // 3. Validate that herd group exists and belongs to the farm
      const herdGroup = await tx.herdGroup.findFirst({
        where: {
          id: dto.herdGroupId,
          farmId,
          deletedAt: null,
        },
      });

      if (!herdGroup) {
        throw new BadRequestException(
          'Herd group not found or does not belong to this farm',
        );
      }

      // 4. Validate date consistency
      if (dto.endAt) {
        this.rulesService.validateDateConsistency(
          new Date(dto.startAt),
          new Date(dto.endAt),
        );
      }

      // 5. Determine initial status based on dates
      const status = this.rulesService.determineInitialStatus(
        dto.startAt,
        dto.endAt,
      );

      // 6. If status is active, validate that resources are available
      if (status === GrazingEventStatus.ACTIVE) {
        await this.rulesService.validateHerdGroupAvailability(dto.herdGroupId);
        await this.rulesService.validatePaddockAvailability(dto.paddockId);

        // Validate paddock has area > 0
        const areaHa = paddock.areaHa?.toNumber() || 0;
        if (areaHa <= 0) {
          throw new UnprocessableEntityException(
            'Paddock area must be greater than 0 to create active grazing event',
          );
        }
      }

      // 7. Get UGM snapshot from herd group
      const ugmSnapshot = herdGroup.ugm ? herdGroup.ugm.toNumber() : null;

      // 8. Create the grazing event
      const createdEvent = await tx.grazingEvent.create({
        data: {
          farmId,
          herdGroupId: dto.herdGroupId,
          paddockId: dto.paddockId,
          status,
          startAt: new Date(dto.startAt),
          endAt: dto.endAt ? new Date(dto.endAt) : null,
          ugmSnapshot: ugmSnapshot ? new Decimal(ugmSnapshot) : null,
          notes: dto.notes,
        },
        include: {
          paddock: true,
          herdGroup: true,
          farm: true,
        },
      });

      // 9. If status is active or done, update PaddockStatus
      if (status === GrazingEventStatus.ACTIVE) {
        const areaHa = paddock.areaHa?.toNumber() || 0;
        const currentUgmPerHa = this.prvCalculator.calculateCurrentUgmPerHa(
          ugmSnapshot || 0,
          areaHa,
        );

        await tx.paddockStatus.upsert({
          where: { paddockId: dto.paddockId },
          create: {
            paddockId: dto.paddockId,
            isOccupied: true,
            activeEventId: createdEvent.id,
            currentUgmPerHa: new Decimal(currentUgmPerHa),
          },
          update: {
            isOccupied: true,
            activeEventId: createdEvent.id,
            currentUgmPerHa: new Decimal(currentUgmPerHa),
          },
        });
      } else if (status === GrazingEventStatus.DONE && dto.endAt) {
        await tx.paddockStatus.upsert({
          where: { paddockId: dto.paddockId },
          create: {
            paddockId: dto.paddockId,
            isOccupied: false,
            activeEventId: null,
            lastGrazedAt: new Date(dto.endAt),
            currentUgmPerHa: null,
          },
          update: {
            isOccupied: false,
            activeEventId: null,
            lastGrazedAt: new Date(dto.endAt),
            currentUgmPerHa: null,
          },
        });
      }

      // 10. Return response
      return GrazingEventResponseDto.fromPrisma(createdEvent);
    });
  }
}
