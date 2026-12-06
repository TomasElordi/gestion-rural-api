import { Injectable, NotFoundException } from '@nestjs/common';
import { GrazingEventStatus, Prisma } from '@prisma/client';
import { PrismaService } from '@prisma/prisma.service';

import {
  BalanceInputs,
  ForageRepository,
  MeasurementFilter,
  PaddockRef,
  PastureMeasurementData,
  SaveMeasurementData,
} from '../../domain/repositories/forage.repository';
import type { ForageSettings } from '../../application/services/forage-balance.calculator';
import { todayIn } from '../../../rainfall/application/services/rain-dates';

const measurementSelect = {
  id: true,
  farmId: true,
  paddockId: true,
  measuredAt: true,
  method: true,
  heightCm: true,
  kgDmPerHa: true,
  photoUrl: true,
  notes: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  paddock: { select: { name: true } },
} satisfies Prisma.PastureMeasurementSelect;

type MeasurementRow = Prisma.PastureMeasurementGetPayload<{
  select: typeof measurementSelect;
}>;

const settingsSelect = {
  forageDensityKgPerCm: true,
  residualKgDmPerHa: true,
  intakePctLiveWeight: true,
} satisfies Prisma.FarmSelect;

type SettingsRow = Prisma.FarmGetPayload<{ select: typeof settingsSelect }>;

/** "YYYY-MM-DD" ↔ columna DATE (Prisma la maneja como medianoche UTC). */
const toDbDate = (date: string) => new Date(`${date}T00:00:00.000Z`);
const fromDbDate = (date: Date) => date.toISOString().slice(0, 10);
/** Día calendario (hora argentina) de un instante, p. ej. la entrada del rodeo. */
const calendarDay = (instant: Date) => todayIn(undefined, instant);
const toNumber = (value: Prisma.Decimal | null) =>
  value === null ? null : Number(value);

@Injectable()
export class PrismaForageRepository implements ForageRepository {
  constructor(private readonly prisma: PrismaService) {}

  async farmBelongsToOrganization(farmId: string, organizationId: string) {
    const farm = await this.prisma.farm.findFirst({
      where: { id: farmId, organizationId, deletedAt: null },
      select: { id: true },
    });
    return farm !== null;
  }

  async getSettings(farmId: string): Promise<ForageSettings> {
    const farm = await this.prisma.farm.findUniqueOrThrow({
      where: { id: farmId },
      select: settingsSelect,
    });
    return this.mapSettings(farm);
  }

  async updateSettings(farmId: string, data: Partial<ForageSettings>) {
    const farm = await this.prisma.farm.update({
      where: { id: farmId },
      data: {
        forageDensityKgPerCm: data.densityKgDmPerCm,
        residualKgDmPerHa: data.residualKgDmPerHa,
        intakePctLiveWeight: data.intakePctLiveWeight,
      },
      select: settingsSelect,
    });
    return this.mapSettings(farm);
  }

  async findPaddocks(farmId: string, ids: string[]): Promise<PaddockRef[]> {
    const rows = await this.prisma.paddock.findMany({
      where: { id: { in: ids }, farmId, deletedAt: null },
      select: { id: true, name: true, areaHa: true },
    });
    return rows.map((row) => ({ ...row, areaHa: toNumber(row.areaHa) }));
  }

  async listMeasurements(farmId: string, filter: MeasurementFilter) {
    const rows = await this.prisma.pastureMeasurement.findMany({
      where: {
        farmId,
        deletedAt: null,
        paddock: { deletedAt: null },
        paddockId: filter.paddockId,
        measuredAt: {
          gte: filter.from ? toDbDate(filter.from) : undefined,
          lte: filter.to ? toDbDate(filter.to) : undefined,
        },
      },
      select: measurementSelect,
      orderBy: [{ measuredAt: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map((row) => this.mapMeasurement(row));
  }

  async findMeasurement(id: string, farmId: string) {
    const row = await this.prisma.pastureMeasurement.findFirst({
      where: { id, farmId, deletedAt: null },
      select: measurementSelect,
    });
    return row ? this.mapMeasurement(row) : null;
  }

  async findMeasurementByPaddockAndDate(paddockId: string, measuredAt: string) {
    const row = await this.prisma.pastureMeasurement.findFirst({
      where: { paddockId, measuredAt: toDbDate(measuredAt), deletedAt: null },
      select: measurementSelect,
    });
    return row ? this.mapMeasurement(row) : null;
  }

  async createMeasurement(
    farmId: string,
    createdById: string,
    data: SaveMeasurementData,
  ) {
    const row = await this.prisma.pastureMeasurement.create({
      data: { ...this.toDbData(data), farmId, createdById },
      select: measurementSelect,
    });
    return this.mapMeasurement(row);
  }

  async upsertMeasurements(
    farmId: string,
    createdById: string,
    data: SaveMeasurementData[],
  ) {
    const rows = await this.prisma.$transaction(async (tx) => {
      const saved: MeasurementRow[] = [];
      for (const item of data) {
        const existing = await tx.pastureMeasurement.findFirst({
          where: {
            paddockId: item.paddockId,
            measuredAt: toDbDate(item.measuredAt),
            deletedAt: null,
          },
          select: { id: true },
        });
        saved.push(
          existing
            ? await tx.pastureMeasurement.update({
                where: { id: existing.id },
                data: this.toDbData(item),
                select: measurementSelect,
              })
            : await tx.pastureMeasurement.create({
                data: { ...this.toDbData(item), farmId, createdById },
                select: measurementSelect,
              }),
        );
      }
      return saved;
    });
    return rows.map((row) => this.mapMeasurement(row));
  }

  async updateMeasurement(
    id: string,
    farmId: string,
    data: SaveMeasurementData,
  ) {
    await this.requireMeasurement(id, farmId);
    const row = await this.prisma.pastureMeasurement.update({
      where: { id },
      data: this.toDbData(data),
      select: measurementSelect,
    });
    return this.mapMeasurement(row);
  }

  async deleteMeasurement(id: string, farmId: string) {
    await this.requireMeasurement(id, farmId);
    await this.prisma.pastureMeasurement.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async loadBalanceInputs(farmId: string): Promise<BalanceInputs> {
    const [paddocks, measurements, activeEvents, lastEnds, herds] =
      await Promise.all([
        this.prisma.paddock.findMany({
          where: { farmId, deletedAt: null, isActive: true },
          select: { id: true, name: true, areaHa: true },
          orderBy: { name: 'asc' },
        }),
        this.prisma.pastureMeasurement.findMany({
          where: { farmId, deletedAt: null },
          distinct: ['paddockId'],
          orderBy: [
            { paddockId: 'asc' },
            { measuredAt: 'desc' },
            { createdAt: 'desc' },
          ],
          select: { paddockId: true, measuredAt: true, kgDmPerHa: true },
        }),
        this.prisma.grazingEvent.findMany({
          where: {
            farmId,
            deletedAt: null,
            status: GrazingEventStatus.active,
          },
          select: {
            paddockId: true,
            startAt: true,
            herdGroup: { select: { id: true, name: true, liveWeightKg: true } },
          },
        }),
        this.prisma.grazingEvent.groupBy({
          by: ['paddockId'],
          where: {
            farmId,
            deletedAt: null,
            status: GrazingEventStatus.done,
            endAt: { not: null },
          },
          _max: { endAt: true },
        }),
        this.prisma.herdGroup.findMany({
          where: { farmId, deletedAt: null },
          select: { id: true, name: true, liveWeightKg: true },
          orderBy: { name: 'asc' },
        }),
      ]);

    const measurementBy = new Map(measurements.map((m) => [m.paddockId, m]));
    const activeBy = new Map(activeEvents.map((e) => [e.paddockId, e]));
    const lastEndBy = new Map(lastEnds.map((e) => [e.paddockId, e._max.endAt]));

    return {
      herds: herds.map((h) => ({ ...h, liveWeightKg: Number(h.liveWeightKg) })),
      paddocks: paddocks.map((p) => {
        const m = measurementBy.get(p.id);
        const active = activeBy.get(p.id);
        const lastEnd = lastEndBy.get(p.id);
        return {
          paddockId: p.id,
          paddockName: p.name,
          areaHa: toNumber(p.areaHa),
          lastMeasurement: m
            ? {
                measuredAt: fromDbDate(m.measuredAt),
                kgDmPerHa: Number(m.kgDmPerHa),
              }
            : null,
          lastGrazingEndedAt: lastEnd ? calendarDay(lastEnd) : null,
          activeGrazing: active
            ? {
                startedAt: calendarDay(active.startAt),
                herd: {
                  ...active.herdGroup,
                  liveWeightKg: Number(active.herdGroup.liveWeightKg),
                },
              }
            : null,
        };
      }),
    };
  }

  private toDbData(data: SaveMeasurementData) {
    return {
      paddockId: data.paddockId,
      measuredAt: toDbDate(data.measuredAt),
      method: data.method,
      heightCm: data.heightCm,
      kgDmPerHa: data.kgDmPerHa,
      notes: data.notes,
    };
  }

  private async requireMeasurement(id: string, farmId: string) {
    if (!(await this.findMeasurement(id, farmId))) {
      throw new NotFoundException('Medición de pasto no encontrada');
    }
  }

  private mapSettings(row: SettingsRow): ForageSettings {
    return {
      densityKgDmPerCm: Number(row.forageDensityKgPerCm),
      residualKgDmPerHa: Number(row.residualKgDmPerHa),
      intakePctLiveWeight: Number(row.intakePctLiveWeight),
    };
  }

  private mapMeasurement(row: MeasurementRow): PastureMeasurementData {
    return {
      id: row.id,
      farmId: row.farmId,
      paddockId: row.paddockId,
      paddockName: row.paddock.name,
      measuredAt: fromDbDate(row.measuredAt),
      method: row.method,
      heightCm: toNumber(row.heightCm),
      kgDmPerHa: Number(row.kgDmPerHa),
      photoUrl: row.photoUrl,
      notes: row.notes,
      createdById: row.createdById,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
