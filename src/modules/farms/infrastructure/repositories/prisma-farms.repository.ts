import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prisma/prisma.service';

@Injectable()
export class PrismaFarmsRepository {
  constructor(private prisma: PrismaService) {}

  async create(params: {
    organizationId: string;
    name: string;
    center?: { lng: number; lat: number };
  }) {
    const { organizationId, name, center } = params;

    if (!center) {
      return this.prisma.farm.create({
        data: { organizationId, name },
        select: { id: true, name: true, organizationId: true, createdAt: true },
      });
    }

    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        name: string;
        organization_id: string;
        created_at: Date;
        updated_at: Date;
      }>
    >`
      INSERT INTO farms (id, organization_id, name, center, created_at, updated_at)
      VALUES (
        gen_random_uuid(),
        ${organizationId}::uuid,
        ${name},
        ST_SetSRID(ST_MakePoint(${center.lng}, ${center.lat}), 4326),
        NOW(),
        NOW()
      )
      RETURNING id, name, organization_id, created_at, updated_at;
    `;

    return {
      id: rows[0].id,
      name: rows[0].name,
      organizationId: rows[0].organization_id,
      createdAt: rows[0].created_at,
    };
  }

  async listByOrganization(organizationId: string) {
    const farms = await this.prisma.$queryRaw<
      Array<{
        id: string;
        name: string;
        created_at: Date;
        updated_at: Date;
        center_lng: number | null;
        center_lat: number | null;
      }>
    >`
      SELECT
        id,
        name,
        created_at,
        updated_at,
        ST_X(center) as center_lng,
        ST_Y(center) as center_lat
      FROM farms
      WHERE organization_id = ${organizationId}::uuid
        AND deleted_at IS NULL
      ORDER BY created_at ASC
    `;

    return farms.map((farm) => ({
      id: farm.id,
      name: farm.name,
      createdAt: farm.created_at,
      updatedAt: farm.updated_at,
      center:
        farm.center_lng !== null && farm.center_lat !== null
          ? { lng: farm.center_lng, lat: farm.center_lat }
          : null,
    }));
  }

  async getById(id: string) {
    const farms = await this.prisma.$queryRaw<
      Array<{
        id: string;
        name: string;
        organization_id: string;
        created_at: Date;
        updated_at: Date;
        center_lng: number | null;
        center_lat: number | null;
      }>
    >`
      SELECT
        id,
        name,
        organization_id,
        created_at,
        updated_at,
        ST_X(center) as center_lng,
        ST_Y(center) as center_lat
      FROM farms
      WHERE id = ${id}::uuid
        AND deleted_at IS NULL
    `;

    if (farms.length === 0) return null;

    const farm = farms[0];
    return {
      id: farm.id,
      name: farm.name,
      organizationId: farm.organization_id,
      createdAt: farm.created_at,
      updatedAt: farm.updated_at,
      center:
        farm.center_lng !== null && farm.center_lat !== null
          ? { lng: farm.center_lng, lat: farm.center_lat }
          : null,
    };
  }

  async update(params: {
    id: string;
    name?: string;
    center?: { lng: number; lat: number } | null;
  }) {
    const { id, name, center } = params;

    // If only updating name (no center changes)
    if (name !== undefined && center === undefined) {
      const farm = await this.prisma.farm.update({
        where: { id },
        data: { name },
        select: {
          id: true,
          name: true,
          organizationId: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      // Fetch center separately
      const farms = await this.prisma.$queryRaw<
        Array<{ center_lng: number | null; center_lat: number | null }>
      >`
        SELECT ST_X(center) as center_lng, ST_Y(center) as center_lat
        FROM farms WHERE id = ${id}::uuid
      `;

      return {
        ...farm,
        center:
          farms[0]?.center_lng !== null && farms[0]?.center_lat !== null
            ? { lng: farms[0].center_lng, lat: farms[0].center_lat }
            : null,
      };
    }

    // If updating center (with or without name)
    if (name !== undefined && center !== undefined && center !== null) {
      // Update both name and center
      const farms = await this.prisma.$queryRaw<
        Array<{
          id: string;
          name: string;
          organization_id: string;
          created_at: Date;
          updated_at: Date;
          center_lng: number | null;
          center_lat: number | null;
        }>
      >`
        UPDATE farms
        SET name = ${name},
            center = ST_SetSRID(ST_MakePoint(${center.lng}, ${center.lat}), 4326),
            updated_at = NOW()
        WHERE id = ${id}::uuid
        RETURNING
          id,
          name,
          organization_id,
          created_at,
          updated_at,
          ST_X(center) as center_lng,
          ST_Y(center) as center_lat
      `;

      if (farms.length === 0) return null;
      const farm = farms[0];
      return {
        id: farm.id,
        name: farm.name,
        organizationId: farm.organization_id,
        createdAt: farm.created_at,
        updatedAt: farm.updated_at,
        center:
          farm.center_lng !== null && farm.center_lat !== null
            ? { lng: farm.center_lng, lat: farm.center_lat }
            : null,
      };
    }

    if (name !== undefined && center === null) {
      // Update name and remove center
      const farms = await this.prisma.$queryRaw<
        Array<{
          id: string;
          name: string;
          organization_id: string;
          created_at: Date;
          updated_at: Date;
          center_lng: number | null;
          center_lat: number | null;
        }>
      >`
        UPDATE farms
        SET name = ${name},
            center = NULL,
            updated_at = NOW()
        WHERE id = ${id}::uuid
        RETURNING
          id,
          name,
          organization_id,
          created_at,
          updated_at,
          ST_X(center) as center_lng,
          ST_Y(center) as center_lat
      `;

      if (farms.length === 0) return null;
      const farm = farms[0];
      return {
        id: farm.id,
        name: farm.name,
        organizationId: farm.organization_id,
        createdAt: farm.created_at,
        updatedAt: farm.updated_at,
        center: null,
      };
    }

    if (center !== undefined && center !== null) {
      // Update only center
      const farms = await this.prisma.$queryRaw<
        Array<{
          id: string;
          name: string;
          organization_id: string;
          created_at: Date;
          updated_at: Date;
          center_lng: number | null;
          center_lat: number | null;
        }>
      >`
        UPDATE farms
        SET center = ST_SetSRID(ST_MakePoint(${center.lng}, ${center.lat}), 4326),
            updated_at = NOW()
        WHERE id = ${id}::uuid
        RETURNING
          id,
          name,
          organization_id,
          created_at,
          updated_at,
          ST_X(center) as center_lng,
          ST_Y(center) as center_lat
      `;

      if (farms.length === 0) return null;
      const farm = farms[0];
      return {
        id: farm.id,
        name: farm.name,
        organizationId: farm.organization_id,
        createdAt: farm.created_at,
        updatedAt: farm.updated_at,
        center:
          farm.center_lng !== null && farm.center_lat !== null
            ? { lng: farm.center_lng, lat: farm.center_lat }
            : null,
      };
    }

    if (center === null) {
      // Remove center only
      const farms = await this.prisma.$queryRaw<
        Array<{
          id: string;
          name: string;
          organization_id: string;
          created_at: Date;
          updated_at: Date;
          center_lng: number | null;
          center_lat: number | null;
        }>
      >`
        UPDATE farms
        SET center = NULL,
            updated_at = NOW()
        WHERE id = ${id}::uuid
        RETURNING
          id,
          name,
          organization_id,
          created_at,
          updated_at,
          ST_X(center) as center_lng,
          ST_Y(center) as center_lat
      `;

      if (farms.length === 0) return null;
      const farm = farms[0];
      return {
        id: farm.id,
        name: farm.name,
        organizationId: farm.organization_id,
        createdAt: farm.created_at,
        updatedAt: farm.updated_at,
        center: null,
      };
    }

    // Nothing to update
    return this.getById(id);
  }
}
