import { Injectable } from '@nestjs/common';

import {
  ForageRepository,
  MeasurementFilter,
  PastureMeasurementData,
} from '../../domain/repositories/forage.repository';
import { assertFarmAccess } from './measurement-rules';

@Injectable()
export class ListMeasurementsUseCase {
  constructor(private readonly repo: ForageRepository) {}

  async execute(
    farmId: string,
    organizationId: string,
    filter: MeasurementFilter,
  ): Promise<PastureMeasurementData[]> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    return this.repo.listMeasurements(farmId, filter);
  }
}
