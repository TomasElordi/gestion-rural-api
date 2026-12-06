import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';

import { FarmLocationRepository } from '../domain/farm-location.repository';
import { FarmLocation } from '../domain/weather.types';

type Row = { lat: number | null; lng: number | null; has_center: boolean };

@Injectable()
export class PrismaFarmLocationRepository implements FarmLocationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getFarmLocation(
    farmId: string,
    organizationId: string,
  ): Promise<FarmLocation | null | undefined> {
    // Usa el centro del campo; si no tiene, el centroide de sus potreros.
    const rows = await this.prisma.$queryRaw<Row[]>`
      WITH loc AS (
        SELECT
          f.center IS NOT NULL AS has_center,
          COALESCE(
            f.center,
            (
              SELECT ST_Centroid(ST_Collect(p.polygon))
              FROM paddocks p
              WHERE p.farm_id = f.id AND p.deleted_at IS NULL
            )
          ) AS point
        FROM farms f
        WHERE f.id = ${farmId}::uuid
          AND f.organization_id = ${organizationId}::uuid
          AND f.deleted_at IS NULL
      )
      SELECT has_center, ST_Y(point) AS lat, ST_X(point) AS lng FROM loc
    `;

    if (rows.length === 0) return undefined;
    const { lat, lng, has_center } = rows[0];
    if (lat === null || lng === null) return null;
    return {
      latitude: Number(lat),
      longitude: Number(lng),
      source: has_center ? 'farm' : 'paddocks',
    };
  }
}
