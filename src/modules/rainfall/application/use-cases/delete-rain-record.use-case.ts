import { Injectable } from '@nestjs/common';

import { RainfallRepository } from '../../domain/repositories/rainfall.repository';
import { assertFarmAccess } from '../services/farm-access';

@Injectable()
export class DeleteRainRecordUseCase {
  constructor(private readonly repo: RainfallRepository) {}

  async execute(
    id: string,
    farmId: string,
    organizationId: string,
  ): Promise<void> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    await this.repo.deleteRecord(id, farmId);
  }
}
