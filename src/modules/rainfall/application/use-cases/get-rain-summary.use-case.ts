import { Injectable } from '@nestjs/common';

import { RainfallRepository } from '../../domain/repositories/rainfall.repository';
import { assertFarmAccess } from '../services/farm-access';
import { todayIn } from '../services/rain-dates';
import {
  RainSummary,
  RainSummaryService,
} from '../services/rain-summary.service';

@Injectable()
export class GetRainSummaryUseCase {
  constructor(
    private readonly repo: RainfallRepository,
    private readonly summary: RainSummaryService,
  ) {}

  async execute(
    farmId: string,
    organizationId: string,
    rainGaugeId?: string,
    now = new Date(),
  ): Promise<RainSummary> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    const today = todayIn(undefined, now);
    const records = await this.repo.listRecords(farmId, {
      from: this.summary.rangeStart(today),
      to: today,
      rainGaugeId,
    });
    return this.summary.summarize(records, today);
  }
}
