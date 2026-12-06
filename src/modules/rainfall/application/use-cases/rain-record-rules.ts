import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import {
  RainfallRepository,
  RainGaugeData,
} from '../../domain/repositories/rainfall.repository';
import { addDays, isValidDate, todayIn } from '../services/rain-dates';

export const DEFAULT_GAUGE_NAME = 'Pluviómetro principal';

/** Valida la fecha: real y no futura (se tolera un día por husos horarios). */
export function assertRecordDate(date: string, now = new Date()): void {
  if (!isValidDate(date)) {
    throw new BadRequestException('La fecha debe tener formato YYYY-MM-DD');
  }
  if (date > addDays(todayIn(undefined, now), 1)) {
    throw new BadRequestException(
      'No se puede cargar lluvia en una fecha futura',
    );
  }
}

/**
 * Devuelve el pluviómetro indicado, o el principal del campo. Si el campo
 * todavía no tiene ninguno, crea el principal.
 */
export async function resolveGauge(
  repo: RainfallRepository,
  farmId: string,
  rainGaugeId?: string,
): Promise<RainGaugeData> {
  if (rainGaugeId) {
    const gauge = await repo.findGauge(rainGaugeId, farmId);
    if (!gauge) throw new NotFoundException('Pluviómetro no encontrado');
    return gauge;
  }
  const existing = await repo.findDefaultGauge(farmId);
  if (existing) return existing;
  return repo.createGauge(farmId, {
    name: DEFAULT_GAUGE_NAME,
    isDefault: true,
  });
}

/** Un pluviómetro tiene como mucho un registro por día. */
export async function assertNoDuplicate(
  repo: RainfallRepository,
  rainGaugeId: string,
  date: string,
  ignoreRecordId?: string,
): Promise<void> {
  const existing = await repo.findRecordByGaugeAndDate(rainGaugeId, date);
  if (existing && existing.id !== ignoreRecordId) {
    throw new ConflictException(
      'Ya hay una lluvia cargada ese día en ese pluviómetro. Editá ese registro.',
    );
  }
}
