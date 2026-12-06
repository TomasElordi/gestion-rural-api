import { Injectable } from '@nestjs/common';

import {
  ForageRepository,
  PastureMeasurementData,
} from '../../domain/repositories/forage.repository';
import {
  assertFarmAccess,
  assertNoDuplicate,
  MeasurementInput,
  requirePaddocks,
  resolveMeasurement,
} from './measurement-rules';

@Injectable()
export class CreateMeasurementUseCase {
  constructor(private readonly repo: ForageRepository) {}

  async execute(
    farmId: string,
    organizationId: string,
    userId: string,
    input: MeasurementInput,
  ): Promise<PastureMeasurementData> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    await requirePaddocks(this.repo, farmId, [input.paddockId]);
    const settings = await this.repo.getSettings(farmId);
    const data = resolveMeasurement(input, settings.densityKgDmPerCm);
    await assertNoDuplicate(this.repo, data.paddockId, data.measuredAt);
    return this.repo.createMeasurement(farmId, userId, data);
  }
}
