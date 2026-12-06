import { Injectable } from '@nestjs/common';

import {
  RainfallRepository,
  RainRecordData,
  RainRecordFilter,
} from '../../domain/repositories/rainfall.repository';
import { assertFarmAccess } from '../services/farm-access';

@Injectable()
export class ListRainRecordsUseCase {
  constructor(private readonly repo: RainfallRepository) {}

  async execute(
    farmId: string,
    organizationId: string,
    filter: RainRecordFilter,
  ): Promise<RainRecordData[]> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    return this.repo.listRecords(farmId, filter);
  }
}
