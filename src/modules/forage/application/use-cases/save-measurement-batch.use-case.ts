import { Injectable } from '@nestjs/common';

import {
  ForageRepository,
  PastureMeasurementData,
} from '../../domain/repositories/forage.repository';
import {
  assertFarmAccess,
  assertUniqueInBatch,
  MeasurementInput,
  requirePaddocks,
  resolveMeasurement,
} from './measurement-rules';

/**
 * Recorrida: guarda la medición de varios potreros juntos. Si un potrero ya
 * tenía medición ese día, se reemplaza.
 */
@Injectable()
export class SaveMeasurementBatchUseCase {
  constructor(private readonly repo: ForageRepository) {}

  async execute(
    farmId: string,
    organizationId: string,
    userId: string,
    items: MeasurementInput[],
  ): Promise<PastureMeasurementData[]> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    assertUniqueInBatch(items);
    await requirePaddocks(
      this.repo,
      farmId,
      items.map((i) => i.paddockId),
    );
    const settings = await this.repo.getSettings(farmId);
    const data = items.map((i) =>
      resolveMeasurement(i, settings.densityKgDmPerCm),
    );
    return this.repo.upsertMeasurements(farmId, userId, data);
  }
}
