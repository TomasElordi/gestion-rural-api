import {
  availableKgDm,
  calculateForageBalance,
  dailyDemandKgDm,
  DEFAULT_FORAGE_SETTINGS,
  HerdInput,
  kgDmFromHeight,
  PaddockForageInput,
  recommendationForDaysLeft,
} from './forage-balance.calculator';

const today = '2026-12-07';
const settings = DEFAULT_FORAGE_SETTINGS;
// 100 UGM de 450 kg: 45.000 kg × 2,5 % = 1.125 kg MS/día.
const herd: HerdInput = { id: 'h1', name: 'Vacas', liveWeightKg: 45_000 };

const paddock = (
  over: Partial<PaddockForageInput> = {},
): PaddockForageInput => ({
  paddockId: 'p1',
  paddockName: 'Potrero 1',
  areaHa: 10,
  lastMeasurement: { measuredAt: today, kgDmPerHa: 2200 },
  lastGrazingEndedAt: null,
  activeGrazing: null,
  ...over,
});

const balanceOf = (p: PaddockForageInput, herds: HerdInput[] = [herd]) =>
  calculateForageBalance([p], herds, settings, today).paddocks[0];

describe('fórmulas', () => {
  it('pasa altura a kg MS/ha con la densidad', () => {
    expect(kgDmFromHeight(8, 250)).toBe(2000);
  });

  it('calcula la demanda diaria por % de peso vivo', () => {
    expect(dailyDemandKgDm(45_000, 2.5)).toBe(1125);
  });

  it('el disponible es lo que hay sobre el remanente, nunca negativo', () => {
    expect(availableKgDm(2200, 10, 1200)).toBe(10_000);
    expect(availableKgDm(1000, 10, 1200)).toBe(0);
  });

  it('recomienda según los días que quedan', () => {
    expect(recommendationForDaysLeft(0.4)).toBe('MOVE_TODAY');
    expect(recommendationForDaysLeft(1)).toBe('MOVE_TODAY');
    expect(recommendationForDaysLeft(1.8)).toBe('MOVE_TOMORROW');
    expect(recommendationForDaysLeft(5)).toBe('OK');
  });
});

describe('potrero libre', () => {
  it('dice cuántos días daría a cada rodeo', () => {
    const b = balanceOf(paddock());
    expect(b.measurementStatus).toBe('OK');
    expect(b.availableKgDm).toBe(10_000);
    expect(b.occupied).toBeNull();
    expect(b.forageDaysByHerd).toEqual([
      { herdGroupId: 'h1', herdGroupName: 'Vacas', days: 8.9 },
    ]);
    expect(b.recommendation).toBe('OK');
  });

  it('sin medición pide medir', () => {
    const b = balanceOf(paddock({ lastMeasurement: null }));
    expect(b.measurementStatus).toBe('MISSING');
    expect(b.availableKgDm).toBeNull();
    expect(b.forageDaysByHerd).toEqual([]);
    expect(b.recommendation).toBe('MEASURE');
  });

  it('una medición de más de 21 días está vieja', () => {
    const b = balanceOf(
      paddock({
        lastMeasurement: { measuredAt: '2026-11-15', kgDmPerHa: 2200 },
      }),
    );
    expect(b.measurementStatus).toBe('STALE');
    expect(b.measurement?.ageDays).toBe(22);
    expect(b.recommendation).toBe('MEASURE');
  });

  it('una medición anterior al último pastoreo no vale', () => {
    const b = balanceOf(
      paddock({
        lastMeasurement: { measuredAt: '2026-12-01', kgDmPerHa: 2500 },
        lastGrazingEndedAt: '2026-12-03',
      }),
    );
    expect(b.measurementStatus).toBe('OUTDATED_BY_GRAZING');
    expect(b.recommendation).toBe('MEASURE');
  });

  it('medir el mismo día que salió el rodeo sí vale (remanente)', () => {
    const b = balanceOf(
      paddock({
        lastMeasurement: { measuredAt: '2026-12-03', kgDmPerHa: 1300 },
        lastGrazingEndedAt: '2026-12-03',
      }),
    );
    expect(b.measurementStatus).toBe('OK');
  });

  it('sin superficie no puede calcular', () => {
    const b = balanceOf(paddock({ areaHa: null }));
    expect(b.availableKgDm).toBeNull();
    expect(b.recommendation).toBe('NO_AREA');
  });
});

describe('potrero ocupado', () => {
  const occupied = (startedAt: string, measuredAt = '2026-12-04') =>
    paddock({
      lastMeasurement: { measuredAt, kgDmPerHa: 2200 },
      activeGrazing: { startedAt, herd },
    });

  it('descuenta lo comido desde la entrada', () => {
    // 10.000 kg − 1.125 × 3 días = 6.625 kg → 5,9 días.
    const b = balanceOf(occupied('2026-12-04'));
    expect(b.availableKgDm).toBe(6625);
    expect(b.occupied).toMatchObject({
      herdGroupId: 'h1',
      dailyDemandKgDm: 1125,
      daysLeft: 5.9,
    });
    expect(b.forageDaysByHerd).toEqual([]);
    expect(b.recommendation).toBe('OK');
  });

  it('si se midió con el rodeo adentro, cuenta desde la medición', () => {
    const b = balanceOf(occupied('2026-11-30', '2026-12-06'));
    expect(b.availableKgDm).toBe(8875);
  });

  it('avisa mover mañana y mover hoy', () => {
    expect(balanceOf(occupied('2026-11-30', '2026-11-30')).recommendation).toBe(
      'MOVE_TOMORROW',
    ); // 10.000 − 7 × 1.125 = 2.125 → 1,9 días
    expect(balanceOf(occupied('2026-11-29', '2026-11-29')).recommendation).toBe(
      'MOVE_TODAY',
    ); // 10.000 − 8 × 1.125 = 1.000 → 0,9 días
  });

  it('no baja de cero', () => {
    const b = balanceOf(occupied('2026-11-25', '2026-11-25'));
    expect(b.availableKgDm).toBe(0);
    expect(b.occupied?.daysLeft).toBe(0);
    expect(b.recommendation).toBe('MOVE_TODAY');
  });

  it('la vejez de la medición se cuenta hasta la entrada', () => {
    // Medida 20 días antes de entrar: vale, aunque hoy tenga 23 días.
    const b = balanceOf(occupied('2026-12-04', '2026-11-14'));
    expect(b.measurementStatus).toBe('OK');
  });

  it('sin medición informa el rodeo pero no los días', () => {
    const b = balanceOf(
      paddock({
        lastMeasurement: null,
        activeGrazing: { startedAt: today, herd },
      }),
    );
    expect(b.occupied?.daysLeft).toBeNull();
    expect(b.occupied?.dailyDemandKgDm).toBe(1125);
    expect(b.recommendation).toBe('MEASURE');
  });
});

describe('totales del campo', () => {
  it('suma el pasto medido y lo divide por la demanda de toda la hacienda', () => {
    const balance = calculateForageBalance(
      [
        paddock(),
        paddock({ paddockId: 'p2', lastMeasurement: null }),
        paddock({
          paddockId: 'p3',
          areaHa: 5,
          lastMeasurement: { measuredAt: today, kgDmPerHa: 3200 },
        }),
      ],
      [herd, { id: 'h2', name: 'Vaquillonas', liveWeightKg: 9000 }],
      settings,
      today,
    );
    expect(balance.totals).toEqual({
      paddockCount: 3,
      measuredPaddockCount: 2,
      totalAvailableKgDm: 20_000,
      totalDailyDemandKgDm: 1350,
      forageDays: 14.8,
    });
  });

  it('sin potreros medidos no informa días (no es lo mismo que cero)', () => {
    const balance = calculateForageBalance(
      [paddock({ lastMeasurement: null })],
      [herd],
      settings,
      today,
    );
    expect(balance.totals.totalAvailableKgDm).toBe(0);
    expect(balance.totals.forageDays).toBeNull();
  });

  it('sin hacienda no hay días', () => {
    const balance = calculateForageBalance([paddock()], [], settings, today);
    expect(balance.totals.forageDays).toBeNull();
  });
});
