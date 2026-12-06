import { Injectable } from '@nestjs/common';

import {
  RainfallRepository,
  RainGaugeData,
  UpdateRainGaugeData,
} from '../../domain/repositories/rainfall.repository';
import { assertFarmAccess } from '../services/farm-access';

@Injectable()
export class UpdateRainGaugeUseCase {
  constructor(private readonly repo: RainfallRepository) {}

  async execute(
    id: string,
    farmId: string,
    organizationId: string,
    data: UpdateRainGaugeData,
  ): Promise<RainGaugeData> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    return this.repo.updateGauge(id, farmId, data);
  }
}
