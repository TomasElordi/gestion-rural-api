import { RainSummaryService } from './rain-summary.service';
import { startOfCampaign, todayIn } from './rain-dates';

const service = new RainSummaryService();
const rec = (date: string, mm: number, rainGaugeId = 'g1') => ({
  date,
  mm,
  rainGaugeId,
});

describe('RainSummaryService', () => {
  const today = '2026-12-06';

  it('suma por período y encuentra la última lluvia', () => {
    const s = service.summarize(
      [
        rec('2026-12-05', 20),
        rec('2026-12-01', 10),
        rec('2026-11-20', 30),
        rec('2026-08-15', 40),
        rec('2026-03-01', 50),
        rec('2026-12-06', 0),
      ],
      today,
    );
    expect(s.last7DaysMm).toBe(30);
    expect(s.last30DaysMm).toBe(60);
    expect(s.monthToDateMm).toBe(30);
    expect(s.campaignStart).toBe('2026-07-01');
    expect(s.campaignToDateMm).toBe(100);
    expect(s.yearToDateMm).toBe(150);
    expect(s.lastRain).toEqual({ date: '2026-12-05', mm: 20 });
    expect(s.daysSinceLastRain).toBe(1);
  });

  it('promedia los pluviómetros que midieron el mismo día', () => {
    const s = service.summarize(
      [rec('2026-12-05', 20, 'g1'), rec('2026-12-05', 30, 'g2')],
      today,
    );
    expect(s.last7DaysMm).toBe(25);
  });

  it('arma 12 meses terminando en el actual', () => {
    const s = service.summarize([rec('2026-01-10', 12.3)], today);
    expect(s.monthly).toHaveLength(12);
    expect(s.monthly[0].month).toBe('2026-01');
    expect(s.monthly[11].month).toBe('2026-12');
    expect(s.monthly[0].mm).toBe(12.3);
  });

  it('sin lluvias devuelve ceros', () => {
    const s = service.summarize([], today);
    expect(s.lastRain).toBeNull();
    expect(s.daysSinceLastRain).toBeNull();
    expect(s.yearToDateMm).toBe(0);
  });

  it('rangeStart cubre año, campaña y 12 meses', () => {
    expect(service.rangeStart('2026-12-06')).toBe('2026-01-01');
    expect(service.rangeStart('2026-03-10')).toBe('2025-04-01');
  });
});

describe('rain-dates', () => {
  it('la campaña arranca el 1 de julio', () => {
    expect(startOfCampaign('2026-06-30')).toBe('2025-07-01');
    expect(startOfCampaign('2026-07-01')).toBe('2026-07-01');
  });

  it('hoy usa la hora de Argentina', () => {
    // 02:00 UTC del 7 es todavía 6 a la noche en Argentina.
    expect(todayIn(undefined, new Date('2026-12-07T02:00:00Z'))).toBe(
      '2026-12-06',
    );
  });
});
