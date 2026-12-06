import { Injectable } from '@nestjs/common';

import {
  CreateRainGaugeData,
  RainfallRepository,
  RainGaugeData,
} from '../../domain/repositories/rainfall.repository';
import { assertFarmAccess } from '../services/farm-access';

@Injectable()
export class CreateRainGaugeUseCase {
  constructor(private readonly repo: RainfallRepository) {}

  async execute(
    farmId: string,
    organizationId: string,
    data: Omit<CreateRainGaugeData, 'isDefault'>,
  ): Promise<RainGaugeData> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    // El primer pluviómetro del campo queda como principal.
    const existing = await this.repo.findDefaultGauge(farmId);
    return this.repo.createGauge(farmId, { ...data, isDefault: !existing });
  }
}
