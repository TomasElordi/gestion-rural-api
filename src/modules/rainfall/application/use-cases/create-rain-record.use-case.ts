import { Injectable } from '@nestjs/common';

import {
  RainfallRepository,
  RainRecordData,
} from '../../domain/repositories/rainfall.repository';
import { assertFarmAccess } from '../services/farm-access';
import {
  assertNoDuplicate,
  assertRecordDate,
  resolveGauge,
} from './rain-record-rules';

export type CreateRainRecordInput = {
  rainGaugeId?: string;
  date: string;
  mm: number;
  notes?: string;
};

@Injectable()
export class CreateRainRecordUseCase {
  constructor(private readonly repo: RainfallRepository) {}

  async execute(
    farmId: string,
    organizationId: string,
    input: CreateRainRecordInput,
  ): Promise<RainRecordData> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    assertRecordDate(input.date);
    const gauge = await resolveGauge(this.repo, farmId, input.rainGaugeId);
    await assertNoDuplicate(this.repo, gauge.id, input.date);

    return this.repo.createRecord(farmId, {
      rainGaugeId: gauge.id,
      date: input.date,
      mm: input.mm,
      notes: input.notes,
    });
  }
}
