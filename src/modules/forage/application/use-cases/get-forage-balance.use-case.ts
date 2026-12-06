import { Injectable } from '@nestjs/common';

import { ForageRepository } from '../../domain/repositories/forage.repository';
import { todayIn } from '../../../rainfall/application/services/rain-dates';
import {
  calculateForageBalance,
  ForageBalance,
} from '../services/forage-balance.calculator';
import { assertFarmAccess } from './measurement-rules';

@Injectable()
export class GetForageBalanceUseCase {
  constructor(private readonly repo: ForageRepository) {}

  async execute(
    farmId: string,
    organizationId: string,
    now = new Date(),
  ): Promise<ForageBalance> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    const [settings, inputs] = await Promise.all([
      this.repo.getSettings(farmId),
      this.repo.loadBalanceInputs(farmId),
    ]);
    return calculateForageBalance(
      inputs.paddocks,
      inputs.herds,
      settings,
      todayIn(undefined, now),
    );
  }
}
