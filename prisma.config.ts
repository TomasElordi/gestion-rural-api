import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // process.env (y no env()) para que `prisma generate` funcione sin DATABASE_URL, p. ej. en CI.
    url: process.env.DATABASE_URL,
  },
});
