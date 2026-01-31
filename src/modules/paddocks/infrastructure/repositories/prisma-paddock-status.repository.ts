import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';
import { PaddockStatusRepository } from '../../domain/repositories/paddock-status.repository';
import { Decimal } from '@prisma/client/runtime/library';

@Injectable()
export class PrismaPaddockStatusRepository extends PaddockStatusRepository {
  constructor(private prisma: PrismaService) {
    super();
  }

  async upsert(
    paddockId: string,
    data: {
      isOccupied: boolean;
      activeEventId: string | null;
      lastGrazedAt?: Date | null;
      currentUgmPerHa?: number | null;
    },
  ): Promise<void> {
    await this.prisma.paddockStatus.upsert({
      where: { paddockId },
      create: {
        paddockId,
        isOccupied: data.isOccupied,
        activeEventId: data.activeEventId,
        lastGrazedAt: data.lastGrazedAt,
        currentUgmPerHa: data.currentUgmPerHa
          ? new Decimal(data.currentUgmPerHa)
          : null,
      },
      update: {
        isOccupied: data.isOccupied,
        activeEventId: data.activeEventId,
        lastGrazedAt: data.lastGrazedAt,
        currentUgmPerHa: data.currentUgmPerHa
          ? new Decimal(data.currentUgmPerHa)
          : null,
      },
    });
  }

  async findByPaddockId(paddockId: string): Promise<{
    paddockId: string;
    isOccupied: boolean;
    activeEventId: string | null;
    lastGrazedAt: Date | null;
    currentUgmPerHa: number | null;
    updatedAt: Date;
  } | null> {
    const status = await this.prisma.paddockStatus.findUnique({
      where: { paddockId },
    });

    if (!status) return null;

    return {
      paddockId: status.paddockId,
      isOccupied: status.isOccupied,
      activeEventId: status.activeEventId,
      lastGrazedAt: status.lastGrazedAt,
      currentUgmPerHa: status.currentUgmPerHa
        ? status.currentUgmPerHa.toNumber()
        : null,
      updatedAt: status.updatedAt,
    };
  }

  async findByPaddockIds(paddockIds: string[]): Promise<
    Array<{
      paddockId: string;
      isOccupied: boolean;
      activeEventId: string | null;
      lastGrazedAt: Date | null;
      currentUgmPerHa: number | null;
      updatedAt: Date;
    }>
  > {
    const statuses = await this.prisma.paddockStatus.findMany({
      where: {
        paddockId: { in: paddockIds },
      },
    });

    return statuses.map((status) => ({
      paddockId: status.paddockId,
      isOccupied: status.isOccupied,
      activeEventId: status.activeEventId,
      lastGrazedAt: status.lastGrazedAt,
      currentUgmPerHa: status.currentUgmPerHa
        ? status.currentUgmPerHa.toNumber()
        : null,
      updatedAt: status.updatedAt,
    }));
  }
}
