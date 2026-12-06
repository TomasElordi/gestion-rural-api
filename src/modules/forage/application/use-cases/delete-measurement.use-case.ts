import { Injectable } from '@nestjs/common';

import { ForageRepository } from '../../domain/repositories/forage.repository';
import { assertFarmAccess } from './measurement-rules';

@Injectable()
export class DeleteMeasurementUseCase {
  constructor(private readonly repo: ForageRepository) {}

  async execute(
    id: string,
    farmId: string,
    organizationId: string,
  ): Promise<void> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    await this.repo.deleteMeasurement(id, farmId);
  }
}
