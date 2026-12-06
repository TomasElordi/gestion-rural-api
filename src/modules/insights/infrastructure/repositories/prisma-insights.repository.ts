import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';
import { Prisma } from '@prisma/client';

import {
  InsightsRepository,
  OccupancyEventData,
  PaddockRestDaysData,
  StockingRateEventData,
  TimelineEventData,
  ActiveAlertEventData,
} from '../../domain/repositories/insights.repository';

@Injectable()
export class PrismaInsightsRepository implements InsightsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getPaddocksRestDays(farmId: string): Promise<PaddockRestDaysData[]> {
    // Get all active paddocks with their last finished grazing event and how
    // many real (active or done) grazings they have had
    const paddocks = await this.prisma.paddock.findMany({
      where: {
        farmId,
        deletedAt: null,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        areaHa: true,
        grazingEvents: {
          where: {
            deletedAt: null,
            status: 'done',
            endAt: { not: null },
          },
          orderBy: { endAt: 'desc' },
          take: 1,
          select: {
            endAt: true,
          },
        },
        _count: {
          select: {
            grazingEvents: {
              where: { deletedAt: null, status: { in: ['done', 'active'] } },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    // Paddocks with a grazing running now (e.g. their first one)
    const activeEvents = await this.prisma.grazingEvent.findMany({
      where: { farmId, deletedAt: null, status: 'active' },
      select: { paddockId: true },
    });
    const occupied = new Set(activeEvents.map((event) => event.paddockId));

    return paddocks.map((paddock) => ({
      paddockId: paddock.id,
      paddockName: paddock.name,
      areaHa: paddock.areaHa ? Number(paddock.areaHa) : 0,
      lastGrazingEndDate: paddock.grazingEvents[0]?.endAt ?? null,
      hasGrazingHistory: paddock._count.grazingEvents > 0,
      isOccupied: occupied.has(paddock.id),
    }));
  }

  async getOccupancyEvents(
    farmId: string,
    from?: Date,
    to?: Date,
  ): Promise<OccupancyEventData[]> {
    const whereClause = this.buildOverlapWhere(farmId, from, to);

    const events = await this.prisma.grazingEvent.findMany({
      where: whereClause,
      select: {
        id: true,
        startAt: true,
        endAt: true,
        status: true,
        paddock: {
          select: {
            id: true,
            name: true,
          },
        },
        herdGroup: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { startAt: 'desc' },
    });

    return events.map((event) => ({
      eventId: event.id,
      paddockId: event.paddock.id,
      paddockName: event.paddock.name,
      herdGroupId: event.herdGroup.id,
      herdGroupName: event.herdGroup.name,
      startAt: event.startAt,
      endAt: event.endAt,
      status: event.status,
    }));
  }

  async getStockingRateEvents(
    farmId: string,
    from?: Date,
    to?: Date,
  ): Promise<StockingRateEventData[]> {
    const whereClause = this.buildOverlapWhere(farmId, from, to);

    const events = await this.prisma.grazingEvent.findMany({
      where: whereClause,
      select: {
        id: true,
        startAt: true,
        endAt: true,
        status: true,
        ugmSnapshot: true,
        paddock: {
          select: {
            id: true,
            name: true,
            areaHa: true,
          },
        },
        herdGroup: {
          select: {
            id: true,
            name: true,
            ugm: true,
          },
        },
      },
      orderBy: { startAt: 'desc' },
    });

    return events.map((event) => ({
      eventId: event.id,
      paddockId: event.paddock.id,
      paddockName: event.paddock.name,
      paddockAreaHa: event.paddock.areaHa ? Number(event.paddock.areaHa) : 0,
      herdGroupId: event.herdGroup.id,
      herdGroupName: event.herdGroup.name,
      ugmSnapshot: event.ugmSnapshot ? Number(event.ugmSnapshot) : null,
      herdGroupCurrentUgm: Number(event.herdGroup.ugm),
      startAt: event.startAt,
      endAt: event.endAt,
      status: event.status,
    }));
  }

  async getTimelineEvents(
    farmId: string,
    from?: Date,
    to?: Date,
  ): Promise<TimelineEventData[]> {
    // Same implementation as stocking rate since we need the same data
    return this.getStockingRateEvents(farmId, from, to);
  }

  async getActiveAlerts(
    farmId: string,
    from?: Date,
    to?: Date,
  ): Promise<ActiveAlertEventData[]> {
    const whereClause: Prisma.GrazingEventWhereInput = {
      farmId,
      deletedAt: null,
      status: 'active', // Only active events for alerts
    };

    // Build date range filter for startAt
    if (from || to) {
      const dateFilter: Prisma.DateTimeFilter = {};
      if (from) {
        dateFilter.gte = from;
      }
      if (to) {
        dateFilter.lte = to;
      }
      whereClause.startAt = dateFilter;
    }

    const events = await this.prisma.grazingEvent.findMany({
      where: whereClause,
      select: {
        id: true,
        startAt: true,
        endAt: true,
        status: true,
        ugmSnapshot: true,
        notes: true,
        paddock: {
          select: {
            id: true,
            name: true,
          },
        },
        herdGroup: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { startAt: 'desc' },
    });

    return events.map((event) => ({
      eventId: event.id,
      paddockId: event.paddock.id,
      paddockName: event.paddock.name,
      herdGroupId: event.herdGroup.id,
      herdGroupName: event.herdGroup.name,
      startAt: event.startAt,
      endAt: event.endAt,
      status: event.status,
      ugmSnapshot: event.ugmSnapshot ? Number(event.ugmSnapshot) : null,
      notes: event.notes,
    }));
  }

  /**
   * Active/done events of a farm that overlap the [from, to] range.
   */
  private buildOverlapWhere(
    farmId: string,
    from?: Date,
    to?: Date,
  ): Prisma.GrazingEventWhereInput {
    const where: Prisma.GrazingEventWhereInput = {
      farmId,
      deletedAt: null,
      status: { in: ['active', 'done'] },
    };

    if (from && to) {
      // Event overlaps with [from, to]
      where.OR = [
        // Starts within range
        { startAt: { gte: from, lte: to } },
        // Ends within range
        { endAt: { gte: from, lte: to } },
        // Spans the entire range
        { startAt: { lte: from }, endAt: { gte: to } },
        // Active events that started before 'to'
        { startAt: { lte: to }, endAt: null },
      ];
    } else if (from) {
      // Events that end after 'from' or are still active
      where.OR = [{ endAt: { gte: from } }, { endAt: null }];
    } else if (to) {
      // Events that start before 'to'
      where.startAt = { lte: to };
    }

    return where;
  }
}
