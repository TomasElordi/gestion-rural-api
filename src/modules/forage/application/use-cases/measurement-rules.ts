import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import {
  ForageRepository,
  MeasurementMethod,
  PaddockRef,
  SaveMeasurementData,
} from '../../domain/repositories/forage.repository';
import {
  addDays,
  isValidDate,
  todayIn,
} from '../../../rainfall/application/services/rain-dates';
import { kgDmFromHeight } from '../services/forage-balance.calculator';

const MAX_HEIGHT_CM = 200;
const MAX_KG_DM_PER_HA = 15_000;

export type MeasurementInput = {
  paddockId: string;
  measuredAt: string;
  method: MeasurementMethod;
  heightCm?: number | null;
  kgDmPerHa?: number | null;
  notes?: string | null;
};

export async function assertFarmAccess(
  repo: ForageRepository,
  farmId: string,
  organizationId: string,
): Promise<void> {
  if (!(await repo.farmBelongsToOrganization(farmId, organizationId))) {
    throw new NotFoundException('Farm not found or access denied');
  }
}

/** Fecha real y no futura (se tolera un día por husos horarios). */
export function assertMeasurementDate(date: string, now = new Date()): void {
  if (!isValidDate(date)) {
    throw new BadRequestException('La fecha debe tener formato YYYY-MM-DD');
  }
  if (date > addDays(todayIn(undefined, now), 1)) {
    throw new BadRequestException(
      'No se puede cargar una medición en una fecha futura',
    );
  }
}

/** Verifica que todos los potreros existan en el campo. */
export async function requirePaddocks(
  repo: ForageRepository,
  farmId: string,
  paddockIds: string[],
): Promise<Map<string, PaddockRef>> {
  const unique = [...new Set(paddockIds)];
  const found = await repo.findPaddocks(farmId, unique);
  if (found.length !== unique.length) {
    throw new NotFoundException('Potrero no encontrado');
  }
  return new Map(found.map((p) => [p.id, p]));
}

/**
 * Deja la medición lista para guardar: con altura calcula kg MS/ha con la
 * densidad del campo; con kg MS/ha directo, descarta la altura.
 */
export function resolveMeasurement(
  input: MeasurementInput,
  densityKgDmPerCm: number,
): SaveMeasurementData {
  assertMeasurementDate(input.measuredAt);
  const base = {
    paddockId: input.paddockId,
    measuredAt: input.measuredAt,
    method: input.method,
    notes: input.notes,
  };

  if (input.method === 'height') {
    if (input.heightCm == null) {
      throw new BadRequestException('Falta la altura del pasto (cm)');
    }
    assertInRange(input.heightCm, MAX_HEIGHT_CM, 'La altura', 'cm');
    return {
      ...base,
      heightCm: input.heightCm,
      kgDmPerHa: kgDmFromHeight(input.heightCm, densityKgDmPerCm),
    };
  }

  if (input.kgDmPerHa == null) {
    throw new BadRequestException('Faltan los kg de materia seca por ha');
  }
  assertInRange(input.kgDmPerHa, MAX_KG_DM_PER_HA, 'Los kg MS/ha', '');
  return { ...base, heightCm: null, kgDmPerHa: input.kgDmPerHa };
}

function assertInRange(
  value: number,
  max: number,
  label: string,
  unit: string,
) {
  if (value < 0 || value > max) {
    throw new BadRequestException(
      `${label} debe estar entre 0 y ${max}${unit ? ` ${unit}` : ''}`,
    );
  }
}

/** Un potrero tiene como mucho una medición por día. */
export async function assertNoDuplicate(
  repo: ForageRepository,
  paddockId: string,
  measuredAt: string,
  ignoreId?: string,
): Promise<void> {
  const existing = await repo.findMeasurementByPaddockAndDate(
    paddockId,
    measuredAt,
  );
  if (existing && existing.id !== ignoreId) {
    throw new ConflictException(
      'Ese potrero ya tiene una medición ese día. Editá esa medición.',
    );
  }
}

/** En una recorrida no puede venir dos veces el mismo potrero el mismo día. */
export function assertUniqueInBatch(items: MeasurementInput[]): void {
  const keys = items.map((i) => `${i.paddockId}|${i.measuredAt}`);
  if (new Set(keys).size !== keys.length) {
    throw new BadRequestException(
      'Hay un potrero repetido en la recorrida para el mismo día',
    );
  }
}
