import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Decimal } from '@prisma/client/runtime/client';
import type { PrismaService } from '@prisma/prisma.service';
import { PRVCalculatorService } from '../../../paddocks/application/services/prv-calculator.service';
import type { GrazingEventRepository } from '../../domain/repositories/grazing-event.repository';
import { GrazingEventStatus } from '../../presentation/dto/update-grazing-event.dto';
import { GrazingEventRulesService } from '../services/grazing-event-rules.service';
import { ActivateGrazingEventUseCase } from './activate-grazing-event.use-case';
import { CreateGrazingEventUseCase } from './create-grazing-event.use-case';
import { FinishGrazingEventUseCase } from './finish-grazing-event.use-case';
import { UpdateGrazingEventUseCase } from './update-grazing-event.use-case';

/**
 * Covers the grazing event lifecycle (planned -> active -> done / canceled)
 * and how each transition keeps PaddockStatus in sync. Prisma is replaced by
 * an in-memory transaction double; no database is needed.
 */

// The real PrismaService needs a generated client and a database; unit tests
// only need the class token, so it is stubbed out.
jest.mock('@prisma/prisma.service', () => ({ PrismaService: class {} }));

const NOW = new Date('2026-03-01T12:00:00.000Z');
const FARM_ID = 'farm-1';
const ORG_ID = 'org-1';
const EVENT_ID = 'event-1';
const PADDOCK_ID = 'paddock-1';
const HERD_ID = 'herd-1';

type EventRow = {
  id: string;
  farmId: string;
  herdGroupId: string;
  paddockId: string;
  status: string;
  startAt: Date;
  endAt: Date | null;
  ugmSnapshot: Decimal | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  paddock: { id: string; areaHa: Decimal | null };
  herdGroup: { id: string; ugm: Decimal | null };
};

const buildEvent = (overrides: Partial<EventRow> = {}): EventRow => ({
  id: EVENT_ID,
  farmId: FARM_ID,
  herdGroupId: HERD_ID,
  paddockId: PADDOCK_ID,
  status: 'planned',
  startAt: new Date('2026-02-27T12:00:00.000Z'),
  endAt: null,
  ugmSnapshot: new Decimal(30),
  notes: null,
  createdAt: new Date('2026-02-20T00:00:00.000Z'),
  updatedAt: new Date('2026-02-20T00:00:00.000Z'),
  paddock: { id: PADDOCK_ID, areaHa: new Decimal(10) },
  herdGroup: { id: HERD_ID, ugm: new Decimal(30) },
  ...overrides,
});

const buildTx = (event: EventRow | null) => {
  const tx = {
    farm: {
      findFirst: jest.fn().mockResolvedValue({ id: FARM_ID }),
    },
    paddock: {
      findFirst: jest.fn().mockResolvedValue(event?.paddock ?? null),
    },
    herdGroup: {
      findFirst: jest.fn().mockResolvedValue(event?.herdGroup ?? null),
    },
    grazingEvent: {
      findFirst: jest.fn().mockResolvedValue(event),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          ...event,
          ...Object.fromEntries(
            Object.entries(data).filter(([, v]) => v !== undefined),
          ),
        }),
      ),
      create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: 'new-event',
          createdAt: NOW,
          updatedAt: NOW,
          notes: null,
          ...data,
        }),
      ),
    },
    paddockStatus: {
      upsert: jest.fn().mockResolvedValue({}),
    },
  };
  const prisma = {
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  } as unknown as PrismaService;
  return { tx, prisma };
};

const unused = {} as never;

type PaddockStatusWrite = {
  isOccupied: boolean;
  activeEventId: string | null;
  currentUgmPerHa: Decimal | null;
  lastGrazedAt?: Date | null;
};
type UpsertArgs = {
  where: { paddockId: string };
  create: PaddockStatusWrite & { paddockId: string };
  update: PaddockStatusWrite;
};
type UpdateArgs = {
  where: { id: string };
  data: {
    startAt?: Date;
    endAt?: Date | null;
    notes?: string;
    status?: string;
  };
};

const firstCallArg = <T>(fn: jest.Mock): T =>
  (fn.mock.calls as unknown[][])[0][0] as T;
const upsertArg = (tx: ReturnType<typeof buildTx>['tx']) =>
  firstCallArg<UpsertArgs>(tx.paddockStatus.upsert);
const updateArg = (tx: ReturnType<typeof buildTx>['tx']) =>
  firstCallArg<UpdateArgs>(tx.grazingEvent.update);

describe('Grazing event transitions', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('planned -> active (ActivateGrazingEventUseCase)', () => {
    const activate = (event: EventRow | null) => {
      const { tx, prisma } = buildTx(event);
      const useCase = new ActivateGrazingEventUseCase(
        unused,
        unused,
        new PRVCalculatorService(),
        prisma,
      );
      return { tx, useCase };
    };

    it('activates a planned event and marks the paddock as occupied', async () => {
      const { tx, useCase } = activate(buildEvent());

      const result = await useCase.execute(EVENT_ID, FARM_ID, ORG_ID);

      expect(result.status).toBe(GrazingEventStatus.ACTIVE);
      expect(tx.grazingEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: EVENT_ID },
          data: { status: 'active', startAt: NOW, endAt: null },
        }),
      );
      const upsert = upsertArg(tx);
      expect(upsert.where).toEqual({ paddockId: PADDOCK_ID });
      expect(upsert.update.isOccupied).toBe(true);
      expect(upsert.update.activeEventId).toBe(EVENT_ID);
      // 30 UGM / 10 ha
      expect(upsert.update.currentUgmPerHa?.toNumber()).toBe(3);
    });

    it('uses the start date from the request when given', async () => {
      const { tx, useCase } = activate(buildEvent());
      await useCase.execute(EVENT_ID, FARM_ID, ORG_ID, {
        startAt: '2026-02-28T08:00:00.000Z',
      });
      expect(updateArg(tx).data.startAt).toEqual(
        new Date('2026-02-28T08:00:00.000Z'),
      );
    });

    it('scopes the lookup to the farm and organization', async () => {
      const { tx, useCase } = activate(buildEvent());
      await useCase.execute(EVENT_ID, FARM_ID, ORG_ID);
      expect(
        firstCallArg<{ where: unknown }>(tx.grazingEvent.findFirst).where,
      ).toEqual(
        expect.objectContaining({
          id: EVENT_ID,
          farmId: FARM_ID,
          farm: { organizationId: ORG_ID, deletedAt: null },
          deletedAt: null,
        }),
      );
    });

    it('fails with NotFound when the event does not exist', async () => {
      const { useCase } = activate(null);
      await expect(useCase.execute(EVENT_ID, FARM_ID, ORG_ID)).rejects.toThrow(
        NotFoundException,
      );
    });

    it.each(['active', 'done', 'canceled'])(
      'refuses to activate an event that is %s',
      async (status) => {
        const { tx, useCase } = activate(buildEvent({ status }));
        await expect(
          useCase.execute(EVENT_ID, FARM_ID, ORG_ID),
        ).rejects.toThrow(ConflictException);
        expect(tx.grazingEvent.update).not.toHaveBeenCalled();
        expect(tx.paddockStatus.upsert).not.toHaveBeenCalled();
      },
    );

    it.each([null, new Decimal(0)])(
      'refuses to activate on a paddock with area %p',
      async (areaHa) => {
        const { useCase } = activate(
          buildEvent({ paddock: { id: PADDOCK_ID, areaHa } }),
        );
        await expect(
          useCase.execute(EVENT_ID, FARM_ID, ORG_ID),
        ).rejects.toThrow(UnprocessableEntityException);
      },
    );

    it('refuses to activate when the paddock is already occupied', async () => {
      const { tx, useCase } = activate(buildEvent());
      tx.grazingEvent.findMany.mockResolvedValue([{ id: 'other-event' }]);
      await expect(useCase.execute(EVENT_ID, FARM_ID, ORG_ID)).rejects.toThrow(
        /other-event/,
      );
      expect(tx.grazingEvent.update).not.toHaveBeenCalled();
    });
  });

  describe('active -> done (FinishGrazingEventUseCase)', () => {
    const finish = (event: EventRow | null) => {
      const { tx, prisma } = buildTx(event);
      const useCase = new FinishGrazingEventUseCase(
        unused,
        unused,
        new PRVCalculatorService(),
        prisma,
      );
      return { tx, useCase };
    };

    it('finishes an active event, records the duration and frees the paddock', async () => {
      // started exactly 2 days before NOW
      const { tx, useCase } = finish(buildEvent({ status: 'active' }));

      const result = await useCase.execute(EVENT_ID, FARM_ID, ORG_ID);

      expect(result.status).toBe(GrazingEventStatus.DONE);
      expect(result.endAt).toEqual(NOW);
      expect(result.durationDays).toBe(2);
      const data = updateArg(tx).data;
      expect(data).toEqual({
        status: 'done',
        endAt: NOW,
        notes: 'Duración: 2 días (48 horas)',
      });
      expect(upsertArg(tx).update).toEqual({
        isOccupied: false,
        activeEventId: null,
        lastGrazedAt: NOW,
        currentUgmPerHa: null,
      });
    });

    it('finishes at the end date from the request when given', async () => {
      const endAt = '2026-02-28T12:00:00.000Z';
      const { tx, useCase } = finish(buildEvent({ status: 'active' }));

      const result = await useCase.execute(EVENT_ID, FARM_ID, ORG_ID, {
        endAt,
      });

      expect(result.endAt).toEqual(new Date(endAt));
      expect(updateArg(tx).data).toEqual({
        status: 'done',
        endAt: new Date(endAt),
        notes: 'Duración: 1 días (24 horas)',
      });
      expect(upsertArg(tx).update.lastGrazedAt).toEqual(new Date(endAt));
    });

    it.each([
      ['before the start', '2026-02-26T12:00:00.000Z'],
      ['equal to the start', '2026-02-27T12:00:00.000Z'],
      ['in the future', '2026-03-02T12:00:00.000Z'],
    ])('rejects an end date %s', async (_, endAt) => {
      const { tx, useCase } = finish(buildEvent({ status: 'active' }));
      await expect(
        useCase.execute(EVENT_ID, FARM_ID, ORG_ID, { endAt }),
      ).rejects.toThrow(BadRequestException);
      expect(tx.grazingEvent.update).not.toHaveBeenCalled();
      expect(tx.paddockStatus.upsert).not.toHaveBeenCalled();
    });

    it('appends the duration to existing notes', async () => {
      const { tx, useCase } = finish(
        buildEvent({ status: 'active', notes: 'Lote de novillos' }),
      );
      await useCase.execute(EVENT_ID, FARM_ID, ORG_ID);
      expect(updateArg(tx).data.notes).toBe(
        'Lote de novillos\n\nDuración: 2 días (48 horas)',
      );
    });

    it('fails with NotFound when the event does not exist', async () => {
      const { useCase } = finish(null);
      await expect(useCase.execute(EVENT_ID, FARM_ID, ORG_ID)).rejects.toThrow(
        NotFoundException,
      );
    });

    it.each(['planned', 'done', 'canceled'])(
      'refuses to finish an event that is %s',
      async (status) => {
        const { tx, useCase } = finish(buildEvent({ status }));
        await expect(
          useCase.execute(EVENT_ID, FARM_ID, ORG_ID),
        ).rejects.toThrow(ConflictException);
        expect(tx.paddockStatus.upsert).not.toHaveBeenCalled();
      },
    );
  });

  describe('status changes through UpdateGrazingEventUseCase', () => {
    const update = (event: EventRow | null) => {
      const { tx, prisma } = buildTx(event);
      const repository = {
        findActiveByHerdGroupId: jest.fn().mockResolvedValue([]),
        findActiveByPaddockId: jest.fn().mockResolvedValue([]),
      };
      const rules = new GrazingEventRulesService(
        repository as unknown as GrazingEventRepository,
      );
      const useCase = new UpdateGrazingEventUseCase(
        unused,
        unused,
        new PRVCalculatorService(),
        prisma,
        rules,
      );
      return { tx, useCase, repository };
    };

    it('planned -> active occupies the paddock after checking availability', async () => {
      const { tx, useCase, repository } = update(buildEvent());

      await useCase.execute(EVENT_ID, FARM_ID, ORG_ID, {
        status: GrazingEventStatus.ACTIVE,
      });

      expect(repository.findActiveByHerdGroupId).toHaveBeenCalledWith(
        HERD_ID,
        EVENT_ID,
      );
      expect(repository.findActiveByPaddockId).toHaveBeenCalledWith(
        PADDOCK_ID,
        EVENT_ID,
      );
      const upsert = upsertArg(tx).update;
      expect(upsert.isOccupied).toBe(true);
      expect(upsert.activeEventId).toBe(EVENT_ID);
      expect(upsert.currentUgmPerHa?.toNumber()).toBe(3);
    });

    it('planned -> active is rejected when the herd group is busy', async () => {
      const { tx, useCase, repository } = update(buildEvent());
      repository.findActiveByHerdGroupId.mockResolvedValue([{ id: 'busy' }]);
      await expect(
        useCase.execute(EVENT_ID, FARM_ID, ORG_ID, {
          status: GrazingEventStatus.ACTIVE,
        }),
      ).rejects.toThrow(ConflictException);
      expect(tx.grazingEvent.update).not.toHaveBeenCalled();
    });

    it('planned -> active is rejected when the paddock has no area', async () => {
      const { useCase } = update(
        buildEvent({ paddock: { id: PADDOCK_ID, areaHa: null } }),
      );
      await expect(
        useCase.execute(EVENT_ID, FARM_ID, ORG_ID, {
          status: GrazingEventStatus.ACTIVE,
        }),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('active -> done frees the paddock and sets lastGrazedAt to the end date', async () => {
      const endAt = '2026-03-01T10:00:00.000Z';
      const { tx, useCase } = update(buildEvent({ status: 'active' }));

      await useCase.execute(EVENT_ID, FARM_ID, ORG_ID, {
        status: GrazingEventStatus.DONE,
        endAt,
      });

      expect(upsertArg(tx).update).toEqual({
        isOccupied: false,
        activeEventId: null,
        lastGrazedAt: new Date(endAt),
        currentUgmPerHa: null,
      });
    });

    it('active -> canceled frees the paddock and keeps the previous lastGrazedAt', async () => {
      const { tx, useCase } = update(buildEvent({ status: 'active' }));

      await useCase.execute(EVENT_ID, FARM_ID, ORG_ID, {
        status: GrazingEventStatus.CANCELED,
      });

      const upsert = upsertArg(tx);
      expect(upsert.update).toEqual({
        isOccupied: false,
        activeEventId: null,
        currentUgmPerHa: null,
      });
      expect(upsert.update).not.toHaveProperty('lastGrazedAt');
    });

    it('active -> done without an end date ends the event now', async () => {
      const { tx, useCase } = update(buildEvent({ status: 'active' }));

      await useCase.execute(EVENT_ID, FARM_ID, ORG_ID, {
        status: GrazingEventStatus.DONE,
      });

      expect(updateArg(tx).data.endAt).toEqual(NOW);
      expect(upsertArg(tx).update.lastGrazedAt).toEqual(NOW);
    });

    it('moving the end date of a done event updates lastGrazedAt', async () => {
      const endAt = '2026-02-28T18:00:00.000Z';
      const { tx, useCase } = update(
        buildEvent({ status: 'done', endAt: NOW }),
      );
      // first lookup: the event itself; second: the latest done event
      tx.grazingEvent.findFirst
        .mockResolvedValueOnce(buildEvent({ status: 'done', endAt: NOW }))
        .mockResolvedValueOnce({ endAt: new Date(endAt) });

      await useCase.execute(EVENT_ID, FARM_ID, ORG_ID, { endAt });

      expect(upsertArg(tx).update).toEqual({ lastGrazedAt: new Date(endAt) });
    });

    it('editing notes without changing status leaves PaddockStatus alone', async () => {
      const { tx, useCase } = update(buildEvent({ status: 'active' }));
      await useCase.execute(EVENT_ID, FARM_ID, ORG_ID, { notes: 'ok' });
      expect(tx.paddockStatus.upsert).not.toHaveBeenCalled();
    });

    it('planned -> canceled does not touch PaddockStatus', async () => {
      const { tx, useCase } = update(buildEvent());
      await useCase.execute(EVENT_ID, FARM_ID, ORG_ID, {
        status: GrazingEventStatus.CANCELED,
      });
      expect(tx.paddockStatus.upsert).not.toHaveBeenCalled();
    });

    it('rejects an end date before the start date', async () => {
      const { tx, useCase } = update(buildEvent({ status: 'active' }));
      await expect(
        useCase.execute(EVENT_ID, FARM_ID, ORG_ID, {
          endAt: '2026-02-01T00:00:00.000Z',
        }),
      ).rejects.toThrow(ConflictException);
      expect(tx.grazingEvent.update).not.toHaveBeenCalled();
    });

    it('fails with NotFound when the farm is not in the organization', async () => {
      const { tx, useCase } = update(buildEvent());
      tx.farm.findFirst.mockResolvedValue(null);
      await expect(
        useCase.execute(EVENT_ID, FARM_ID, ORG_ID, { notes: 'x' }),
      ).rejects.toThrow('Farm not found or access denied');
    });
  });

  describe('initial status on creation (CreateGrazingEventUseCase)', () => {
    const create = (event: EventRow) => {
      const { tx, prisma } = buildTx(event);
      const repository = {
        findActiveByHerdGroupId: jest.fn().mockResolvedValue([]),
        findActiveByPaddockId: jest.fn().mockResolvedValue([]),
      };
      const useCase = new CreateGrazingEventUseCase(
        unused,
        unused,
        new PRVCalculatorService(),
        prisma,
        new GrazingEventRulesService(
          repository as unknown as GrazingEventRepository,
        ),
      );
      return { tx, useCase, repository };
    };

    const baseDto = { paddockId: PADDOCK_ID, herdGroupId: HERD_ID };

    it('creates a planned event for a future start without touching PaddockStatus', async () => {
      const { tx, useCase, repository } = create(buildEvent());
      const result = await useCase.execute(FARM_ID, ORG_ID, {
        ...baseDto,
        startAt: '2026-03-05T00:00:00.000Z',
      });
      expect(result.status).toBe(GrazingEventStatus.PLANNED);
      expect(repository.findActiveByPaddockId).not.toHaveBeenCalled();
      expect(tx.paddockStatus.upsert).not.toHaveBeenCalled();
    });

    it('creates an active event for a past start, snapshotting UGM and occupying the paddock', async () => {
      const { tx, useCase } = create(buildEvent());
      const result = await useCase.execute(FARM_ID, ORG_ID, {
        ...baseDto,
        startAt: '2026-02-28T00:00:00.000Z',
      });
      expect(result.status).toBe(GrazingEventStatus.ACTIVE);
      expect(result.ugmSnapshot).toBe(30);
      const upsert = upsertArg(tx).update;
      expect(upsert.isOccupied).toBe(true);
      expect(upsert.activeEventId).toBe('new-event');
      expect(upsert.currentUgmPerHa?.toNumber()).toBe(3);
    });

    it('creates a done event when an end date is given and records lastGrazedAt', async () => {
      const { tx, useCase } = create(buildEvent());
      const result = await useCase.execute(FARM_ID, ORG_ID, {
        ...baseDto,
        startAt: '2026-02-20T00:00:00.000Z',
        endAt: '2026-02-23T00:00:00.000Z',
      });
      expect(result.status).toBe(GrazingEventStatus.DONE);
      expect(result.durationDays).toBe(3);
      expect(upsertArg(tx).update).toEqual(
        expect.objectContaining({
          isOccupied: false,
          lastGrazedAt: new Date('2026-02-23T00:00:00.000Z'),
        }),
      );
    });

    it('creates a planned event for a future start even with an end date', async () => {
      const { tx, useCase } = create(buildEvent());
      const result = await useCase.execute(FARM_ID, ORG_ID, {
        ...baseDto,
        startAt: '2026-03-05T00:00:00.000Z',
        endAt: '2026-03-08T00:00:00.000Z',
      });
      expect(result.status).toBe(GrazingEventStatus.PLANNED);
      expect(tx.paddockStatus.upsert).not.toHaveBeenCalled();
    });

    it('rejects an active event on a paddock that is already occupied', async () => {
      const { tx, useCase, repository } = create(buildEvent());
      repository.findActiveByPaddockId.mockResolvedValue([{ id: 'busy' }]);
      await expect(
        useCase.execute(FARM_ID, ORG_ID, {
          ...baseDto,
          startAt: '2026-02-28T00:00:00.000Z',
        }),
      ).rejects.toThrow(ConflictException);
      expect(tx.grazingEvent.create).not.toHaveBeenCalled();
    });

    it('rejects a paddock from another farm', async () => {
      const { tx, useCase } = create(buildEvent());
      tx.paddock.findFirst.mockResolvedValue(null);
      await expect(
        useCase.execute(FARM_ID, ORG_ID, {
          ...baseDto,
          startAt: '2026-02-28T00:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
