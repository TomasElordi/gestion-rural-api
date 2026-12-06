import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const connectionString = process.env.DATABASE_URL!;
    // SSL solo para Supabase (o si se fuerza con DATABASE_SSL=true).
    // Un Postgres local no usa SSL.
    const useSsl =
      process.env.DATABASE_SSL === 'true' ||
      connectionString.includes('supabase.com');

    const pool = new Pool({
      connectionString,
      ssl: useSsl
        ? {
            rejectUnauthorized: false, // Necesario para certificados de Supabase
            // Verifica que el hostname sea de Supabase para mayor seguridad
            checkServerIdentity: (host) => {
              if (!host.includes('supabase.com')) {
                return new Error('Invalid server hostname');
              }
              return undefined;
            },
          }
        : false,
    });

    super({
      adapter: new PrismaPg(pool),
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
