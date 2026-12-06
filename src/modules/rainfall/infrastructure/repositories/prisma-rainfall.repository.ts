import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@prisma/prisma.service';

import {
  CreateRainGaugeData,
  CreateRainRecordData,
  RainfallRepository,
  RainGaugeData,
  RainRecordData,
  RainRecordFilter,
  UpdateRainGaugeData,
  UpdateRainRecordData,
} from '../../domain/repositories/rainfall.repository';

const gaugeSelect = {
  id: true,
  farmId: true,
  name: true,
  latitude: true,
  longitude: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.RainGaugeSelect;

const recordSelect = {
  id: true,
  farmId: true,
  rainGaugeId: true,
  date: true,
  mm: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  rainGauge: { select: { name: true } },
} satisfies Prisma.RainRecordSelect;

type RecordRow = Prisma.RainRecordGetPayload<{ select: typeof recordSelect }>;

/** "YYYY-MM-DD" ↔ columna DATE (Prisma la maneja como medianoche UTC). */
const toDbDate = (date: string) => new Date(`${date}T00:00:00.000Z`);
const fromDbDate = (date: Date) => date.toISOString().slice(0, 10);

@Injectable()
export class PrismaRainfallRepository implements RainfallRepository {
  constructor(private readonly prisma: PrismaService) {}

  async farmBelongsToOrganization(farmId: string, organizationId: string) {
    const farm = await this.prisma.farm.findFirst({
      where: { id: farmId, organizationId, deletedAt: null },
      select: { id: true },
    });
    return farm !== null;
  }

  listGauges(farmId: string): Promise<RainGaugeData[]> {
    return this.prisma.rainGauge.findMany({
      where: { farmId, deletedAt: null },
      select: gaugeSelect,
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
  }

  findGauge(id: string, farmId: string): Promise<RainGaugeData | null> {
    return this.prisma.rainGauge.findFirst({
      where: { id, farmId, deletedAt: null },
      select: gaugeSelect,
    });
  }

  findDefaultGauge(farmId: string): Promise<RainGaugeData | null> {
    return this.prisma.rainGauge.findFirst({
      where: { farmId, deletedAt: null },
      select: gaugeSelect,
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
  }

  createGauge(farmId: string, data: CreateRainGaugeData) {
    return this.prisma.rainGauge.create({
      data: {
        farmId,
        name: data.name,
        latitude: data.latitude ?? null,
        longitude: data.longitude ?? null,
        isDefault: data.isDefault ?? false,
      },
      select: gaugeSelect,
    });
  }

  async updateGauge(id: string, farmId: string, data: UpdateRainGaugeData) {
    await this.requireGauge(id, farmId);
    return this.prisma.rainGauge.update({
      where: { id },
      data,
      select: gaugeSelect,
    });
  }

  async deleteGauge(id: string, farmId: string) {
    await this.requireGauge(id, farmId);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.rainRecord.updateMany({
        where: { rainGaugeId: id, deletedAt: null },
        data: { deletedAt: now },
      }),
      this.prisma.rainGauge.update({
        where: { id },
        data: { deletedAt: now, isDefault: false },
      }),
    ]);
  }

  async listRecords(farmId: string, filter: RainRecordFilter) {
    const rows = await this.prisma.rainRecord.findMany({
      where: {
        farmId,
        deletedAt: null,
        rainGauge: { deletedAt: null },
        rainGaugeId: filter.rainGaugeId,
        date: {
          gte: filter.from ? toDbDate(filter.from) : undefined,
          lte: filter.to ? toDbDate(filter.to) : undefined,
        },
      },
      select: recordSelect,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map((row) => this.mapRecord(row));
  }

  async findRecord(id: string, farmId: string) {
    const row = await this.prisma.rainRecord.findFirst({
      where: { id, farmId, deletedAt: null },
      select: recordSelect,
    });
    return row ? this.mapRecord(row) : null;
  }

  async findRecordByGaugeAndDate(rainGaugeId: string, date: string) {
    const row = await this.prisma.rainRecord.findFirst({
      where: { rainGaugeId, date: toDbDate(date), deletedAt: null },
      select: recordSelect,
    });
    return row ? this.mapRecord(row) : null;
  }

  async createRecord(farmId: string, data: CreateRainRecordData) {
    const row = await this.prisma.rainRecord.create({
      data: {
        farmId,
        rainGaugeId: data.rainGaugeId,
        date: toDbDate(data.date),
        mm: data.mm,
        notes: data.notes ?? null,
      },
      select: recordSelect,
    });
    return this.mapRecord(row);
  }

  async updateRecord(id: string, farmId: string, data: UpdateRainRecordData) {
    await this.requireRecord(id, farmId);
    const row = await this.prisma.rainRecord.update({
      where: { id },
      data: {
        rainGaugeId: data.rainGaugeId,
        date: data.date ? toDbDate(data.date) : undefined,
        mm: data.mm,
        notes: data.notes,
      },
      select: recordSelect,
    });
    return this.mapRecord(row);
  }

  async deleteRecord(id: string, farmId: string) {
    await this.requireRecord(id, farmId);
    await this.prisma.rainRecord.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  private async requireGauge(id: string, farmId: string) {
    if (!(await this.findGauge(id, farmId))) {
      throw new NotFoundException('Pluviómetro no encontrado');
    }
  }

  private async requireRecord(id: string, farmId: string) {
    if (!(await this.findRecord(id, farmId))) {
      throw new NotFoundException('Registro de lluvia no encontrado');
    }
  }

  private mapRecord(row: RecordRow): RainRecordData {
    return {
      id: row.id,
      farmId: row.farmId,
      rainGaugeId: row.rainGaugeId,
      rainGaugeName: row.rainGauge.name,
      date: fromDbDate(row.date),
      mm: Number(row.mm),
      notes: row.notes,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
