import { Injectable, NotFoundException } from '@nestjs/common';

import {
  ForageRepository,
  PastureMeasurementData,
  SaveMeasurementData,
} from '../../domain/repositories/forage.repository';
import {
  assertFarmAccess,
  assertMeasurementDate,
  assertNoDuplicate,
  MeasurementInput,
  requirePaddocks,
  resolveMeasurement,
} from './measurement-rules';

@Injectable()
export class UpdateMeasurementUseCase {
  constructor(private readonly repo: ForageRepository) {}

  async execute(
    id: string,
    farmId: string,
    organizationId: string,
    changes: Partial<MeasurementInput>,
  ): Promise<PastureMeasurementData> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    const current = await this.repo.findMeasurement(id, farmId);
    if (!current)
      throw new NotFoundException('Medición de pasto no encontrada');

    if (changes.paddockId !== undefined) {
      await requirePaddocks(this.repo, farmId, [changes.paddockId]);
    }
    const data = isRemeasure(changes)
      ? await this.remeasure(farmId, current, changes)
      : keepValue(current, changes);
    await assertNoDuplicate(this.repo, data.paddockId, data.measuredAt, id);
    return this.repo.updateMeasurement(id, farmId, data);
  }

  /** Cambió el método o el valor: se recalcula con la densidad actual. */
  private async remeasure(
    farmId: string,
    current: PastureMeasurementData,
    changes: Partial<MeasurementInput>,
  ): Promise<SaveMeasurementData> {
    const settings = await this.repo.getSettings(farmId);
    return resolveMeasurement(
      {
        paddockId: changes.paddockId ?? current.paddockId,
        measuredAt: changes.measuredAt ?? current.measuredAt,
        method: changes.method ?? current.method,
        heightCm: pick(changes.heightCm, current.heightCm),
        kgDmPerHa: pick(changes.kgDmPerHa, current.kgDmPerHa),
        notes: pick(changes.notes, current.notes),
      },
      settings.densityKgDmPerCm,
    );
  }
}

const isRemeasure = (changes: Partial<MeasurementInput>) =>
  changes.method !== undefined ||
  changes.heightCm !== undefined ||
  changes.kgDmPerHa !== undefined;

/**
 * Solo cambian potrero, fecha o notas: se conserva el valor guardado, aunque
 * la densidad del campo haya cambiado desde que se midió.
 */
function keepValue(
  current: PastureMeasurementData,
  changes: Partial<MeasurementInput>,
): SaveMeasurementData {
  const measuredAt = changes.measuredAt ?? current.measuredAt;
  assertMeasurementDate(measuredAt);
  return {
    paddockId: changes.paddockId ?? current.paddockId,
    measuredAt,
    method: current.method,
    heightCm: current.heightCm,
    kgDmPerHa: current.kgDmPerHa,
    notes: pick(changes.notes, current.notes),
  };
}

const pick = <T>(change: T | undefined, current: T) =>
  change !== undefined ? change : current;
