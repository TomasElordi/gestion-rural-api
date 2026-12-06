import { daysBetween } from '../../../rainfall/application/services/rain-dates';

/**
 * Balance forrajero: cruza el pasto medido en cada potrero con lo que come
 * la hacienda. Todo son funciones puras sobre fechas de calendario
 * (YYYY-MM-DD) para poder testearlas sin base de datos.
 *
 * No se cuenta el rebrote: la estimación es conservadora a propósito, para
 * que el error sea mover un día antes y no sobrepastorear.
 */

export type ForageSettings = {
  /** kg MS/ha por cada cm de altura. */
  densityKgDmPerCm: number;
  /** Pasto que se deja en el potrero al salir (kg MS/ha). */
  residualKgDmPerHa: number;
  /** Consumo diario como % del peso vivo. */
  intakePctLiveWeight: number;
};

export const DEFAULT_FORAGE_SETTINGS: ForageSettings = {
  densityKgDmPerCm: 250,
  residualKgDmPerHa: 1200,
  intakePctLiveWeight: 2.5,
};

/** Una medición más vieja que esto ya no sirve para decidir. */
export const STALE_AFTER_DAYS = 21;
export const MOVE_TODAY_MAX_DAYS = 1;
export const MOVE_TOMORROW_MAX_DAYS = 2;

export type MeasurementStatus =
  | 'OK'
  | 'MISSING'
  | 'STALE'
  /** Se midió antes del último pastoreo: ese pasto ya se comió. */
  | 'OUTDATED_BY_GRAZING';

export type ForageRecommendation =
  'MOVE_TODAY' | 'MOVE_TOMORROW' | 'OK' | 'MEASURE' | 'NO_AREA';

export type HerdInput = {
  id: string;
  name: string;
  liveWeightKg: number;
};

export type PaddockForageInput = {
  paddockId: string;
  paddockName: string;
  areaHa: number | null;
  lastMeasurement: { measuredAt: string; kgDmPerHa: number } | null;
  /** Día en que terminó el último pastoreo cerrado. */
  lastGrazingEndedAt: string | null;
  activeGrazing: { startedAt: string; herd: HerdInput } | null;
};

export type HerdForageDays = {
  herdGroupId: string;
  herdGroupName: string;
  days: number | null;
};

export type PaddockForageBalance = {
  paddockId: string;
  paddockName: string;
  areaHa: number | null;
  measurement: {
    measuredAt: string;
    kgDmPerHa: number;
    ageDays: number;
  } | null;
  measurementStatus: MeasurementStatus;
  /** Pasto aprovechable hoy (sobre el remanente), en kg MS. */
  availableKgDm: number | null;
  occupied: {
    herdGroupId: string;
    herdGroupName: string;
    startedAt: string;
    dailyDemandKgDm: number;
    daysLeft: number | null;
  } | null;
  /** Para potreros libres: cuántos días daría a cada rodeo. */
  forageDaysByHerd: HerdForageDays[];
  recommendation: ForageRecommendation;
};

export type FarmForageTotals = {
  paddockCount: number;
  measuredPaddockCount: number;
  totalAvailableKgDm: number;
  totalDailyDemandKgDm: number;
  /** Días de pasto para toda la hacienda con lo medido. */
  forageDays: number | null;
};

export type ForageBalance = {
  date: string;
  settings: ForageSettings;
  totals: FarmForageTotals;
  paddocks: PaddockForageBalance[];
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export function kgDmFromHeight(heightCm: number, densityKgDmPerCm: number) {
  return round1(heightCm * densityKgDmPerCm);
}

export function dailyDemandKgDm(liveWeightKg: number, intakePct: number) {
  return round1((liveWeightKg * intakePct) / 100);
}

/** Pasto aprovechable de un potrero: lo que hay por encima del remanente. */
export function availableKgDm(
  kgDmPerHa: number,
  areaHa: number,
  residualKgDmPerHa: number,
) {
  return round1(Math.max(0, kgDmPerHa - residualKgDmPerHa) * areaHa);
}

export function forageDays(available: number, dailyDemand: number) {
  return dailyDemand > 0 ? round1(available / dailyDemand) : null;
}

export function recommendationForDaysLeft(
  daysLeft: number | null,
): ForageRecommendation {
  if (daysLeft === null) return 'OK';
  if (daysLeft <= MOVE_TODAY_MAX_DAYS) return 'MOVE_TODAY';
  if (daysLeft <= MOVE_TOMORROW_MAX_DAYS) return 'MOVE_TOMORROW';
  return 'OK';
}

/**
 * Estado de la medición. La edad se cuenta hasta la entrada del rodeo si el
 * potrero está ocupado (desde ahí manda el consumo), y hasta hoy si no.
 */
export function measurementStatus(
  input: PaddockForageInput,
  today: string,
): MeasurementStatus {
  const m = input.lastMeasurement;
  if (!m) return 'MISSING';
  if (input.lastGrazingEndedAt && m.measuredAt < input.lastGrazingEndedAt) {
    return 'OUTDATED_BY_GRAZING';
  }
  const reference = input.activeGrazing
    ? maxDate(m.measuredAt, input.activeGrazing.startedAt)
    : today;
  return daysBetween(m.measuredAt, reference) > STALE_AFTER_DAYS
    ? 'STALE'
    : 'OK';
}

const maxDate = (a: string, b: string) => (a > b ? a : b);

function balanceForPaddock(
  input: PaddockForageInput,
  herds: HerdInput[],
  settings: ForageSettings,
  today: string,
): PaddockForageBalance {
  const status = measurementStatus(input, today);
  const m = input.lastMeasurement;
  const hasArea = input.areaHa !== null && input.areaHa > 0;
  const usable = status === 'OK' && hasArea && m !== null;

  const atMeasurement = usable
    ? availableKgDm(m.kgDmPerHa, input.areaHa!, settings.residualKgDmPerHa)
    : null;

  const grazing = input.activeGrazing
    ? occupiedBalance(input.activeGrazing, m, atMeasurement, settings, today)
    : null;
  const occupied = grazing?.occupied ?? null;
  const availableNow = grazing ? grazing.availableNow : atMeasurement;

  return {
    paddockId: input.paddockId,
    paddockName: input.paddockName,
    areaHa: input.areaHa,
    measurement: m ? { ...m, ageDays: daysBetween(m.measuredAt, today) } : null,
    measurementStatus: status,
    availableKgDm: availableNow,
    occupied,
    forageDaysByHerd:
      occupied || atMeasurement === null
        ? []
        : herds.map((herd) => ({
            herdGroupId: herd.id,
            herdGroupName: herd.name,
            days: forageDays(
              atMeasurement,
              dailyDemandKgDm(herd.liveWeightKg, settings.intakePctLiveWeight),
            ),
          })),
    recommendation: !hasArea
      ? 'NO_AREA'
      : !usable
        ? 'MEASURE'
        : recommendationForDaysLeft(occupied?.daysLeft ?? null),
  };
}

function occupiedBalance(
  grazing: NonNullable<PaddockForageInput['activeGrazing']>,
  measurement: PaddockForageInput['lastMeasurement'],
  atMeasurement: number | null,
  settings: ForageSettings,
  today: string,
): {
  occupied: NonNullable<PaddockForageBalance['occupied']>;
  /** Pasto que queda hoy, descontado lo comido desde la medición o la entrada. */
  availableNow: number | null;
} {
  const demand = dailyDemandKgDm(
    grazing.herd.liveWeightKg,
    settings.intakePctLiveWeight,
  );
  let availableNow: number | null = null;
  if (atMeasurement !== null && measurement) {
    const eatingSince = maxDate(measurement.measuredAt, grazing.startedAt);
    const elapsed = Math.max(0, daysBetween(eatingSince, today));
    availableNow = round1(Math.max(0, atMeasurement - demand * elapsed));
  }

  return {
    occupied: {
      herdGroupId: grazing.herd.id,
      herdGroupName: grazing.herd.name,
      startedAt: grazing.startedAt,
      dailyDemandKgDm: demand,
      daysLeft: availableNow === null ? null : forageDays(availableNow, demand),
    },
    availableNow,
  };
}

function totalsFor(
  paddocks: PaddockForageBalance[],
  herds: HerdInput[],
  settings: ForageSettings,
): FarmForageTotals {
  const measured = paddocks.filter((p) => p.availableKgDm !== null);
  const totalAvailable = round1(
    measured.reduce((sum, p) => sum + (p.availableKgDm ?? 0), 0),
  );
  const totalDemand = round1(
    herds.reduce(
      (sum, h) =>
        sum + dailyDemandKgDm(h.liveWeightKg, settings.intakePctLiveWeight),
      0,
    ),
  );
  return {
    paddockCount: paddocks.length,
    measuredPaddockCount: measured.length,
    totalAvailableKgDm: totalAvailable,
    totalDailyDemandKgDm: totalDemand,
    // Sin ningún potrero medido no se sabe cuánto pasto hay: null, no 0.
    forageDays:
      measured.length === 0 ? null : forageDays(totalAvailable, totalDemand),
  };
}

export function calculateForageBalance(
  paddocks: PaddockForageInput[],
  herds: HerdInput[],
  settings: ForageSettings,
  today: string,
): ForageBalance {
  const balances = paddocks.map((p) =>
    balanceForPaddock(p, herds, settings, today),
  );
  return {
    date: today,
    settings,
    totals: totalsFor(balances, herds, settings),
    paddocks: balances,
  };
}
