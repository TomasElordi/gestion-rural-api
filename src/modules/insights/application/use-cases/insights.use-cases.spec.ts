import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PrismaService } from '@prisma/prisma.service';
import type {
  ActiveAlertEventData,
  InsightsRepository,
  OccupancyEventData,
  StockingRateEventData,
} from '../../domain/repositories/insights.repository';
import {
  GetActiveAlertsUseCase,
  GetOccupancyUseCase,
  GetRestDaysUseCase,
  GetStockingRateUseCase,
  GetTimelineUseCase,
} from './index';

// The real PrismaService needs a generated client and a database; unit tests
// only need the class token, so it is stubbed out.
jest.mock('@prisma/prisma.service', () => ({ PrismaService: class {} }));

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const NOW = new Date('2026-03-01T12:00:00.000Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const FARM_ID = 'farm-1';
const ORG_ID = 'org-1';

const buildPrisma = (farm: unknown = { id: FARM_ID }) =>
  ({
    farm: { findFirst: jest.fn().mockResolvedValue(farm) },
  }) as unknown as PrismaService & {
    farm: { findFirst: jest.Mock };
  };

const buildRepository = () => ({
  getPaddocksRestDays: jest.fn().mockResolvedValue([]),
  getOccupancyEvents: jest.fn().mockResolvedValue([]),
  getStockingRateEvents: jest.fn().mockResolvedValue([]),
  getTimelineEvents: jest.fn().mockResolvedValue([]),
  getActiveAlerts: jest.fn().mockResolvedValue([]),
});

const asRepo = (repo: ReturnType<typeof buildRepository>) =>
  repo as unknown as InsightsRepository;

const config = (env: Record<string, unknown> = {}) => new ConfigService(env);

const occupancyEvent = (
  overrides: Partial<OccupancyEventData> = {},
): OccupancyEventData => ({
  eventId: 'event-1',
  paddockId: 'paddock-1',
  paddockName: 'Potrero 1',
  herdGroupId: 'herd-1',
  herdGroupName: 'Novillos',
  startAt: ago(2 * DAY_MS),
  endAt: null,
  status: 'active',
  ...overrides,
});

const stockingEvent = (
  overrides: Partial<StockingRateEventData> = {},
): StockingRateEventData => ({
  ...occupancyEvent(),
  paddockAreaHa: 10,
  ugmSnapshot: 25,
  herdGroupCurrentUgm: 40,
  ...overrides,
});

describe('Insights use cases', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('farm access', () => {
    const cases: Array<
      [
        string,
        (
          p: PrismaService,
          r: InsightsRepository,
        ) => { execute: (...a: string[]) => Promise<unknown> },
      ]
    > = [
      ['rest days', (p, r) => new GetRestDaysUseCase(r, p)],
      ['occupancy', (p, r) => new GetOccupancyUseCase(r, p, config())],
      ['stocking rate', (p, r) => new GetStockingRateUseCase(r, p, config())],
      ['timeline', (p, r) => new GetTimelineUseCase(r, p, config())],
      ['active alerts', (p, r) => new GetActiveAlertsUseCase(r, p)],
    ];

    it.each(cases)(
      '%s rejects a farm outside the organization',
      async (_name, build) => {
        const prisma = buildPrisma(null);
        const { findFirst } = prisma.farm as { findFirst: jest.Mock };
        const repo = buildRepository();
        const useCase = build(prisma, asRepo(repo));

        await expect(useCase.execute(FARM_ID, ORG_ID)).rejects.toThrow(
          NotFoundException,
        );
        expect(findFirst).toHaveBeenCalledWith({
          where: { id: FARM_ID, organizationId: ORG_ID, deletedAt: null },
        });
        for (const fn of Object.values(repo)) {
          expect(fn).not.toHaveBeenCalled();
        }
      },
    );
  });

  describe('GetRestDaysUseCase', () => {
    it('counts whole days since the last grazing ended', async () => {
      const repo = buildRepository();
      repo.getPaddocksRestDays.mockResolvedValue([
        {
          paddockId: 'p1',
          paddockName: 'Norte',
          areaHa: 12.5,
          lastGrazingEndDate: ago(30 * DAY_MS + 23 * HOUR_MS),
          hasGrazingHistory: true,
          isOccupied: false,
        },
        {
          paddockId: 'p2',
          paddockName: 'Sur',
          areaHa: 8,
          lastGrazingEndDate: null,
          hasGrazingHistory: false,
          isOccupied: false,
        },
      ]);

      const result = await new GetRestDaysUseCase(
        asRepo(repo),
        buildPrisma(),
      ).execute(FARM_ID, ORG_ID);

      expect(result.calculatedAt).toBe(NOW.toISOString());
      expect(result.paddocks).toEqual([
        {
          paddockId: 'p1',
          paddockName: 'Norte',
          areaHa: 12.5,
          restDays: 30,
          neverGrazed: false,
          isOccupied: false,
          lastGrazingEndDate: ago(30 * DAY_MS + 23 * HOUR_MS).toISOString(),
        },
        {
          paddockId: 'p2',
          paddockName: 'Sur',
          areaHa: 8,
          restDays: null,
          neverGrazed: true,
          isOccupied: false,
          lastGrazingEndDate: null,
        },
      ]);
    });

    it('does not report a paddock in its first grazing as never grazed', async () => {
      const repo = buildRepository();
      repo.getPaddocksRestDays.mockResolvedValue([
        {
          paddockId: 'p1',
          paddockName: 'Norte',
          areaHa: 12.5,
          lastGrazingEndDate: null,
          hasGrazingHistory: true,
          isOccupied: true,
        },
      ]);

      const result = await new GetRestDaysUseCase(
        asRepo(repo),
        buildPrisma(),
      ).execute(FARM_ID, ORG_ID);

      expect(result.paddocks[0]).toMatchObject({
        neverGrazed: false,
        isOccupied: true,
        restDays: null,
      });
    });

    it('has no rest days while a later grazing is running', async () => {
      const repo = buildRepository();
      repo.getPaddocksRestDays.mockResolvedValue([
        {
          paddockId: 'p1',
          paddockName: 'Norte',
          areaHa: 12.5,
          lastGrazingEndDate: ago(60 * DAY_MS),
          hasGrazingHistory: true,
          isOccupied: true,
        },
      ]);

      const result = await new GetRestDaysUseCase(
        asRepo(repo),
        buildPrisma(),
      ).execute(FARM_ID, ORG_ID);

      expect(result.paddocks[0]).toMatchObject({
        neverGrazed: false,
        isOccupied: true,
        restDays: null,
      });
    });
  });

  describe('GetOccupancyUseCase', () => {
    it('measures finished events from start to end', async () => {
      const repo = buildRepository();
      repo.getOccupancyEvents.mockResolvedValue([
        occupancyEvent({
          startAt: new Date('2026-02-01T00:00:00.000Z'),
          endAt: new Date('2026-02-02T12:00:00.000Z'),
          status: 'done',
        }),
      ]);

      const result = await new GetOccupancyUseCase(
        asRepo(repo),
        buildPrisma(),
        config(),
      ).execute(FARM_ID, ORG_ID);

      expect(result.events[0]).toEqual(
        expect.objectContaining({
          occupancyHours: 36,
          occupancyDays: 1.5,
          exceedsThreshold: false,
          endAt: '2026-02-02T12:00:00.000Z',
        }),
      );
    });

    it('measures active events up to now', async () => {
      const repo = buildRepository();
      repo.getOccupancyEvents.mockResolvedValue([
        occupancyEvent({ startAt: ago(2 * DAY_MS + 90 * 60 * 1000) }),
      ]);

      const result = await new GetOccupancyUseCase(
        asRepo(repo),
        buildPrisma(),
        config(),
      ).execute(FARM_ID, ORG_ID);

      expect(result.events[0].occupancyHours).toBe(49);
      expect(result.events[0].occupancyDays).toBe(2.06);
      expect(result.events[0].endAt).toBeNull();
    });

    it('flags events longer than the default 3-day threshold only when strictly above it', async () => {
      const repo = buildRepository();
      repo.getOccupancyEvents.mockResolvedValue([
        occupancyEvent({ eventId: 'exactly-3', startAt: ago(3 * DAY_MS) }),
        occupancyEvent({
          eventId: 'over-3',
          startAt: ago(3 * DAY_MS + HOUR_MS),
        }),
      ]);

      const result = await new GetOccupancyUseCase(
        asRepo(repo),
        buildPrisma(),
        config(),
      ).execute(FARM_ID, ORG_ID);

      expect(result.thresholdDays).toBe(3);
      expect(result.events.map((e) => [e.eventId, e.exceedsThreshold])).toEqual(
        [
          ['exactly-3', false],
          ['over-3', true],
        ],
      );
    });

    it('uses PRV_MAX_OCCUPANCY_DAYS from config', async () => {
      const repo = buildRepository();
      repo.getOccupancyEvents.mockResolvedValue([
        occupancyEvent({ startAt: ago(2 * DAY_MS) }),
      ]);

      const result = await new GetOccupancyUseCase(
        asRepo(repo),
        buildPrisma(),
        config({ PRV_MAX_OCCUPANCY_DAYS: 1 }),
      ).execute(FARM_ID, ORG_ID);

      expect(result.thresholdDays).toBe(1);
      expect(result.events[0].exceedsThreshold).toBe(true);
    });

    it('passes the date range to the repository and echoes it as dates', async () => {
      const repo = buildRepository();
      const result = await new GetOccupancyUseCase(
        asRepo(repo),
        buildPrisma(),
        config(),
      ).execute(FARM_ID, ORG_ID, '2026-02-01', '2026-02-28');

      expect(repo.getOccupancyEvents).toHaveBeenCalledWith(
        FARM_ID,
        new Date('2026-02-01'),
        new Date('2026-02-28'),
      );
      expect(result.fromDate).toBe('2026-02-01');
      expect(result.toDate).toBe('2026-02-28');
    });

    it('returns empty range strings when no range is given', async () => {
      const repo = buildRepository();
      const result = await new GetOccupancyUseCase(
        asRepo(repo),
        buildPrisma(),
        config(),
      ).execute(FARM_ID, ORG_ID);

      expect(repo.getOccupancyEvents).toHaveBeenCalledWith(
        FARM_ID,
        undefined,
        undefined,
      );
      expect(result.fromDate).toBe('');
      expect(result.toDate).toBe('');
    });
  });

  describe('GetStockingRateUseCase', () => {
    const run = async (
      events: StockingRateEventData[],
      env: Record<string, unknown> = {},
    ) => {
      const repo = buildRepository();
      repo.getStockingRateEvents.mockResolvedValue(events);
      return new GetStockingRateUseCase(
        asRepo(repo),
        buildPrisma(),
        config(env),
      ).execute(FARM_ID, ORG_ID);
    };

    it('divides the UGM snapshot by the paddock area', async () => {
      const result = await run([stockingEvent()]);
      expect(result.events[0].eventUgm).toBe(25);
      expect(result.events[0].ugmPerHa).toBe(2.5);
    });

    it('falls back to the current herd group UGM when there is no snapshot', async () => {
      const result = await run([stockingEvent({ ugmSnapshot: null })]);
      expect(result.events[0].eventUgm).toBe(40);
      expect(result.events[0].ugmPerHa).toBe(4);
    });

    it('keeps a snapshot of 0 instead of falling back', async () => {
      const result = await run([stockingEvent({ ugmSnapshot: 0 })]);
      expect(result.events[0].eventUgm).toBe(0);
    });

    it('rounds UGM/ha to two decimals', async () => {
      const result = await run([
        stockingEvent({ ugmSnapshot: 10, paddockAreaHa: 3 }),
      ]);
      expect(result.events[0].ugmPerHa).toBe(3.33);
    });

    it('returns 0 UGM/ha for a paddock without area', async () => {
      const result = await run([stockingEvent({ paddockAreaHa: 0 })]);
      expect(result.events[0].ugmPerHa).toBe(0);
    });

    it('leaves exceedsThreshold null when no threshold is configured', async () => {
      const result = await run([stockingEvent()]);
      expect(result.thresholdUgmPerHa).toBeNull();
      expect(result.events[0].exceedsThreshold).toBeNull();
    });

    it('compares against PRV_MAX_UGM_PER_HA when configured', async () => {
      const result = await run(
        [
          stockingEvent({ eventId: 'at', ugmSnapshot: 20 }), // 2.0
          stockingEvent({ eventId: 'over', ugmSnapshot: 21 }), // 2.1
        ],
        { PRV_MAX_UGM_PER_HA: 2 },
      );
      expect(result.thresholdUgmPerHa).toBe(2);
      expect(result.events.map((e) => [e.eventId, e.exceedsThreshold])).toEqual(
        [
          ['at', false],
          ['over', true],
        ],
      );
    });
  });

  describe('GetTimelineUseCase', () => {
    it('combines occupancy and stocking rate per event', async () => {
      const repo = buildRepository();
      repo.getTimelineEvents.mockResolvedValue([
        stockingEvent({
          startAt: ago(4 * DAY_MS),
          endAt: null,
          ugmSnapshot: 50,
          paddockAreaHa: 10,
        }),
        stockingEvent({
          eventId: 'event-2',
          startAt: new Date('2026-02-01T00:00:00.000Z'),
          endAt: new Date('2026-02-02T00:00:00.000Z'),
          status: 'done',
          ugmSnapshot: null,
          herdGroupCurrentUgm: 10,
          paddockAreaHa: 10,
        }),
      ]);

      const result = await new GetTimelineUseCase(
        asRepo(repo),
        buildPrisma(),
        config({ PRV_MAX_UGM_PER_HA: 3 }),
      ).execute(FARM_ID, ORG_ID);

      expect(result.occupancyThresholdDays).toBe(3);
      expect(result.stockingRateThresholdUgmPerHa).toBe(3);
      expect(result.events[0]).toEqual(
        expect.objectContaining({
          occupancyDays: 4,
          occupancyHours: 96,
          ugmPerHa: 5,
          occupancyExceedsThreshold: true,
          stockingRateExceedsThreshold: true,
        }),
      );
      expect(result.events[1]).toEqual(
        expect.objectContaining({
          eventUgm: 10,
          occupancyDays: 1,
          ugmPerHa: 1,
          occupancyExceedsThreshold: false,
          stockingRateExceedsThreshold: false,
        }),
      );
    });

    it('leaves the stocking flag null without a configured threshold', async () => {
      const repo = buildRepository();
      repo.getTimelineEvents.mockResolvedValue([stockingEvent()]);
      const result = await new GetTimelineUseCase(
        asRepo(repo),
        buildPrisma(),
        config(),
      ).execute(FARM_ID, ORG_ID);
      expect(result.stockingRateThresholdUgmPerHa).toBeNull();
      expect(result.events[0].stockingRateExceedsThreshold).toBeNull();
    });
  });

  describe('GetActiveAlertsUseCase', () => {
    const alert = (
      overrides: Partial<ActiveAlertEventData> = {},
    ): ActiveAlertEventData => ({
      ...occupancyEvent(),
      ugmSnapshot: 12,
      notes: null,
      ...overrides,
    });

    it('maps active events with their occupancy so far, longest first', async () => {
      const repo = buildRepository();
      repo.getActiveAlerts.mockResolvedValue([
        alert({ eventId: 'short', startAt: ago(6 * HOUR_MS) }),
        alert({ eventId: 'long', startAt: ago(5 * DAY_MS), notes: 'revisar' }),
      ]);

      const result = await new GetActiveAlertsUseCase(
        asRepo(repo),
        buildPrisma(),
      ).execute(FARM_ID, ORG_ID);

      expect(result.calculatedAt).toBe(NOW.toISOString());
      expect(result.events.map((e) => e.id)).toEqual(['long', 'short']);
      expect(result.events[0]).toEqual({
        id: 'long',
        paddockId: 'paddock-1',
        paddockName: 'Potrero 1',
        herdGroupId: 'herd-1',
        herdGroupName: 'Novillos',
        entryDate: ago(5 * DAY_MS).toISOString(),
        exitDate: null,
        status: 'active',
        occupancyDays: 5,
        occupancyHours: 120,
        ugmSnapshot: 12,
        notes: 'revisar',
      });
      expect(result.events[1].occupancyHours).toBe(6);
      expect(result.events[1].occupancyDays).toBe(0.25);
    });

    it('reports a missing UGM snapshot as 0', async () => {
      const repo = buildRepository();
      repo.getActiveAlerts.mockResolvedValue([alert({ ugmSnapshot: null })]);
      const result = await new GetActiveAlertsUseCase(
        asRepo(repo),
        buildPrisma(),
      ).execute(FARM_ID, ORG_ID);
      expect(result.events[0].ugmSnapshot).toBe(0);
    });
  });
});
