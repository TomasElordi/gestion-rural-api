import { Injectable } from '@nestjs/common';

import { ForageRepository } from '../../domain/repositories/forage.repository';
import type { ForageSettings } from '../services/forage-balance.calculator';
import { assertFarmAccess } from './measurement-rules';

@Injectable()
export class GetForageSettingsUseCase {
  constructor(private readonly repo: ForageRepository) {}

  async execute(farmId: string, organizationId: string) {
    await assertFarmAccess(this.repo, farmId, organizationId);
    return this.repo.getSettings(farmId);
  }
}

/**
 * Cambia los parámetros del balance. Las mediciones ya guardadas conservan
 * sus kg MS/ha: la densidad nueva se aplica a las que se carguen después.
 */
@Injectable()
export class UpdateForageSettingsUseCase {
  constructor(private readonly repo: ForageRepository) {}

  async execute(
    farmId: string,
    organizationId: string,
    data: Partial<ForageSettings>,
  ): Promise<ForageSettings> {
    await assertFarmAccess(this.repo, farmId, organizationId);
    return this.repo.updateSettings(farmId, data);
  }
}
