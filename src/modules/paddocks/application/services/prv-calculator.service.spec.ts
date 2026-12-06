import { PRVCalculatorService, PRVState } from './prv-calculator.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-03-01T12:00:00.000Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY_MS);

describe('PRVCalculatorService', () => {
  let service: PRVCalculatorService;

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    service = new PRVCalculatorService();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('calculatePRVMetrics', () => {
    it('returns OCCUPIED with the active event and current load when occupied', () => {
      const lastGrazedAt = daysAgo(60);
      const metrics = service.calculatePRVMetrics(
        true,
        'event-1',
        lastGrazedAt,
        2.5,
      );

      expect(metrics).toEqual({
        state: PRVState.OCCUPIED,
        lastGrazedAt,
        restDays: null,
        currentUgmPerHa: 2.5,
        activeEventId: 'event-1',
      });
    });

    it('does not report OCCUPIED when the flag is set but there is no active event id', () => {
      const metrics = service.calculatePRVMetrics(true, null, null, 2.5);
      expect(metrics.state).toBe(PRVState.NO_HISTORY);
    });

    it('returns NO_HISTORY when the paddock was never grazed', () => {
      expect(service.calculatePRVMetrics(false, null, null, 3)).toEqual({
        state: PRVState.NO_HISTORY,
        lastGrazedAt: null,
        restDays: null,
        currentUgmPerHa: null,
        activeEventId: null,
      });
    });

    it('returns RESTING while rest days are below the 45-day threshold', () => {
      const lastGrazedAt = daysAgo(10);
      expect(
        service.calculatePRVMetrics(false, null, lastGrazedAt, null),
      ).toEqual({
        state: PRVState.RESTING,
        lastGrazedAt,
        restDays: 10,
        currentUgmPerHa: null,
        activeEventId: null,
      });
    });

    it('keeps RESTING at exactly 45 rest days (threshold is exclusive)', () => {
      const metrics = service.calculatePRVMetrics(
        false,
        null,
        daysAgo(45),
        null,
      );
      expect(metrics.state).toBe(PRVState.RESTING);
      expect(metrics.restDays).toBe(45);
    });

    it('returns READY once rest days exceed 45', () => {
      const metrics = service.calculatePRVMetrics(
        false,
        null,
        daysAgo(46),
        null,
      );
      expect(metrics.state).toBe(PRVState.READY);
      expect(metrics.restDays).toBe(46);
    });

    it('floors partial days when counting rest days', () => {
      const metrics = service.calculatePRVMetrics(
        false,
        null,
        daysAgo(45.9),
        null,
      );
      expect(metrics.restDays).toBe(45);
      expect(metrics.state).toBe(PRVState.RESTING);
    });

    it('reports 0 rest days for a paddock released moments ago', () => {
      const metrics = service.calculatePRVMetrics(
        false,
        null,
        new Date(NOW.getTime() - 60 * 1000),
        null,
      );
      expect(metrics.restDays).toBe(0);
      expect(metrics.state).toBe(PRVState.RESTING);
    });
  });

  describe('calculateCurrentUgmPerHa', () => {
    it('divides the UGM snapshot by the paddock area', () => {
      expect(service.calculateCurrentUgmPerHa(30, 12)).toBe(2.5);
    });

    it('returns 0 when there is no UGM', () => {
      expect(service.calculateCurrentUgmPerHa(0, 10)).toBe(0);
    });

    it.each([0, -5])('throws when area is %p', (area) => {
      expect(() => service.calculateCurrentUgmPerHa(10, area)).toThrow(
        'Area must be greater than 0',
      );
    });
  });

  describe('calculateDuration', () => {
    it('returns duration in hours and days', () => {
      const start = new Date('2026-01-01T00:00:00.000Z');
      const end = new Date('2026-01-03T12:00:00.000Z');
      expect(service.calculateDuration(start, end)).toEqual({
        durationHours: 60,
        durationDays: 2.5,
      });
    });

    it('rounds to two decimals', () => {
      const start = new Date('2026-01-01T00:00:00.000Z');
      const end = new Date('2026-01-01T00:20:00.000Z'); // 1/3 hour
      expect(service.calculateDuration(start, end)).toEqual({
        durationHours: 0.33,
        durationDays: 0.01,
      });
    });
  });
});
