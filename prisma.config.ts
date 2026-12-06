import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // process.env (y no env()) para que `prisma generate` funcione sin DATABASE_URL, p. ej. en CI.
    // Solo lo usa el CLI (migrate). DIRECT_URL = conexión directa o Session pooler (5432) de Supabase,
    // porque migrate no funciona por el pooler en modo transacción (6543). La app usa DATABASE_URL.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  },
});
