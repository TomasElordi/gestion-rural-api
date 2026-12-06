import { Injectable, NotFoundException } from '@nestjs/common';

import {
  RainfallRepository,
  RainRecordData,
  UpdateRainRecordData,
} from '../../domain/repositories/rainfall.repository';
import { assertFarmAccess } from '../services/farm-access';
import {
  assertNoDuplicate,
  assertRecordDate,
  resolveGauge,
} from './rain-record-rules';

@Injectable()
export class UpdateRainRecordUseCase {
  constructor(private readonly repo: RainfallRepository) {}

  async execute(
    id: string,
    farmId: string,
    organizationId: string,
    data: UpdateRainRecordData,
  ): Promise<RainRecordData> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    const current = await this.repo.findRecord(id, farmId);
    if (!current)
      throw new NotFoundException('Registro de lluvia no encontrado');

    if (data.date !== undefined) assertRecordDate(data.date);
    if (data.rainGaugeId !== undefined) {
      await resolveGauge(this.repo, farmId, data.rainGaugeId);
    }
    await assertNoDuplicate(
      this.repo,
      data.rainGaugeId ?? current.rainGaugeId,
      data.date ?? current.date,
      id,
    );

    return this.repo.updateRecord(id, farmId, data);
  }
}
