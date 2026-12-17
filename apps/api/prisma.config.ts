import path from 'node:path';
import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Prisma 7 does not load .env by itself. Locally the file lives at the repo root;
// in CI the variables come from the environment and the file does not exist.
config({ path: path.resolve(import.meta.dirname, '../../.env'), quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  // Migrations run as the schema owner, never as the runtime user (ADR 0008).
  datasource: {
    url: process.env.MIGRATION_DATABASE_URL,
  },
});
