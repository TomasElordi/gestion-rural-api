import { ConflictException } from '@nestjs/common';
import { GrazingEventRepository } from '../../domain/repositories/grazing-event.repository';
import { GrazingEventStatus } from '../../presentation/dto/update-grazing-event.dto';
import { GrazingEventRulesService } from './grazing-event-rules.service';

const NOW = new Date('2026-03-01T12:00:00.000Z');

describe('GrazingEventRulesService', () => {
  let repository: jest.Mocked<
    Pick<
      GrazingEventRepository,
      'findActiveByHerdGroupId' | 'findActiveByPaddockId'
    >
  >;
  let service: GrazingEventRulesService;

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    repository = {
      findActiveByHerdGroupId: jest.fn().mockResolvedValue([]),
      findActiveByPaddockId: jest.fn().mockResolvedValue([]),
    };
    service = new GrazingEventRulesService(
      repository as unknown as GrazingEventRepository,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('determineInitialStatus', () => {
    it('is planned when the start date is in the future', () => {
      expect(service.determineInitialStatus('2026-03-02T00:00:00.000Z')).toBe(
        GrazingEventStatus.PLANNED,
      );
    });

    it('is active when the start date is in the past and there is no end date', () => {
      expect(service.determineInitialStatus('2026-02-28T00:00:00.000Z')).toBe(
        GrazingEventStatus.ACTIVE,
      );
    });

    it('is active when the start date is exactly now', () => {
      expect(service.determineInitialStatus(NOW.toISOString())).toBe(
        GrazingEventStatus.ACTIVE,
      );
    });

    it('is done when the end date has already passed', () => {
      expect(
        service.determineInitialStatus(
          '2026-02-20T00:00:00.000Z',
          '2026-02-23T00:00:00.000Z',
        ),
      ).toBe(GrazingEventStatus.DONE);
    });

    it('is planned for a future start even when an end date is given', () => {
      expect(
        service.determineInitialStatus(
          '2026-04-01T00:00:00.000Z',
          '2026-04-03T00:00:00.000Z',
        ),
      ).toBe(GrazingEventStatus.PLANNED);
    });

    it('is active when it already started and the end date is still ahead', () => {
      expect(
        service.determineInitialStatus(
          '2026-02-28T00:00:00.000Z',
          '2026-03-05T00:00:00.000Z',
        ),
      ).toBe(GrazingEventStatus.ACTIVE);
    });
  });

  describe('validateDateConsistency', () => {
    const start = new Date('2026-02-01T00:00:00.000Z');

    it('accepts an end date after the start date', () => {
      expect(() =>
        service.validateDateConsistency(
          start,
          new Date('2026-02-02T00:00:00.000Z'),
        ),
      ).not.toThrow();
    });

    it('accepts a missing end date', () => {
      expect(() => service.validateDateConsistency(start)).not.toThrow();
    });

    it('rejects an end date equal to the start date', () => {
      expect(() =>
        service.validateDateConsistency(start, new Date(start)),
      ).toThrow(ConflictException);
    });

    it('rejects an end date before the start date', () => {
      expect(() =>
        service.validateDateConsistency(
          start,
          new Date('2026-01-31T00:00:00.000Z'),
        ),
      ).toThrow('End date must be after start date');
    });
  });

  describe('availability checks', () => {
    it('passes when the herd group has no active events', async () => {
      await expect(
        service.validateHerdGroupAvailability('herd-1', 'event-1'),
      ).resolves.toBeUndefined();
      expect(repository.findActiveByHerdGroupId).toHaveBeenCalledWith(
        'herd-1',
        'event-1',
      );
    });

    it('rejects a herd group already in an active event', async () => {
      repository.findActiveByHerdGroupId.mockResolvedValue([
        { id: 'other-event' } as never,
      ]);
      await expect(
        service.validateHerdGroupAvailability('herd-1'),
      ).rejects.toThrow(
        new ConflictException(
          'Herd group is already in an active grazing event (ID: other-event)',
        ),
      );
    });

    it('rejects a paddock already occupied by an active event', async () => {
      repository.findActiveByPaddockId.mockResolvedValue([
        { id: 'other-event' } as never,
      ]);
      await expect(
        service.validatePaddockAvailability('paddock-1'),
      ).rejects.toThrow(ConflictException);
    });

    it('validateActivation checks herd group and paddock, excluding the event itself', async () => {
      await service.validateActivation('event-1', 'herd-1', 'paddock-1');
      expect(repository.findActiveByHerdGroupId).toHaveBeenCalledWith(
        'herd-1',
        'event-1',
      );
      expect(repository.findActiveByPaddockId).toHaveBeenCalledWith(
        'paddock-1',
        'event-1',
      );
    });
  });
});
