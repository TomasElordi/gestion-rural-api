import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';
import { PrismaFarmsRepository } from '../../infrastructure/repositories/prisma-farms.repository';

@Injectable()
export class UpdateFarmUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly farmsRepo: PrismaFarmsRepository,
  ) {}

  async execute(input: {
    farmId: string;
    organizationId: string;
    name?: string;
    center?: { lng: number; lat: number } | null;
  }) {
    // Validate farm ownership
    const farm = await this.prisma.farm.findFirst({
      where: {
        id: input.farmId,
        organizationId: input.organizationId,
        deletedAt: null,
      },
    });

    if (!farm) {
      throw new NotFoundException('Farm not found or access denied');
    }

    // Delegate to repository
    return this.farmsRepo.update({
      id: input.farmId,
      name: input.name,
      center: input.center,
    });
  }
}
