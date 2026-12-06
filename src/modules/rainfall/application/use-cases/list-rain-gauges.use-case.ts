import { Injectable } from '@nestjs/common';

import {
  RainfallRepository,
  RainGaugeData,
} from '../../domain/repositories/rainfall.repository';
import { assertFarmAccess } from '../services/farm-access';

@Injectable()
export class ListRainGaugesUseCase {
  constructor(private readonly repo: RainfallRepository) {}

  async execute(
    farmId: string,
    organizationId: string,
  ): Promise<RainGaugeData[]> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    return this.repo.listGauges(farmId);
  }
}
