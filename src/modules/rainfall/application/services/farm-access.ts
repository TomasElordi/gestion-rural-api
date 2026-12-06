import { NotFoundException } from '@nestjs/common';

import { RainfallRepository } from '../../domain/repositories/rainfall.repository';

export async function assertFarmAccess(
  repo: RainfallRepository,
  farmId: string,
  organizationId: string,
): Promise<void> {
  if (!(await repo.farmBelongsToOrganization(farmId, organizationId))) {
    throw new NotFoundException('Farm not found or access denied');
  }
}
