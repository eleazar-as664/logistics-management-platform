/**
 * Development seed: fictional data only. Idempotent: running it twice changes nothing.
 * Runs as the runtime role (DATABASE_URL): seeding is DML, not DDL.
 *
 *   npm run db:seed -w apps/api
 */
import path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from '@node-rs/argon2';
import { config } from 'dotenv';
import { PrismaClient, type UserRole } from '../src/generated/prisma/client.js';

config({ path: path.resolve(import.meta.dirname, '../../../.env'), quiet: true });

const databaseUrl = process.env.DATABASE_URL;
const password = process.env.SEED_USER_PASSWORD;
if (!databaseUrl) throw new Error('DATABASE_URL is required');
if (!password || password.length < 12) {
  throw new Error('SEED_USER_PASSWORD is required (at least 12 characters)');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

const BRANCHES = [
  { code: 'CDMX-CEN', name: 'Ciudad de México Centro', address: 'Av. Ficticia 100, CDMX' },
  { code: 'GDL-NTE', name: 'Guadalajara Norte', address: 'Calle Inventada 200, Guadalajara' },
];

const USERS: Array<{ email: string; fullName: string; role: UserRole; branches: string[] }> = [
  { email: 'admin@example.test', fullName: 'Ana Admin', role: 'ADMIN', branches: [] },
  {
    email: 'coord.cdmx@example.test',
    fullName: 'Carlos Coordinador',
    role: 'COORDINATOR',
    branches: ['CDMX-CEN'],
  },
  {
    email: 'coord.gdl@example.test',
    fullName: 'Gabriela Coordinadora',
    role: 'COORDINATOR',
    branches: ['GDL-NTE'],
  },
  {
    email: 'driver1@example.test',
    fullName: 'Diego Chofer',
    role: 'DRIVER',
    branches: ['CDMX-CEN'],
  },
  {
    email: 'driver2@example.test',
    fullName: 'Daniela Chofer',
    role: 'DRIVER',
    branches: ['CDMX-CEN'],
  },
  { email: 'driver3@example.test', fullName: 'Hugo Chofer', role: 'DRIVER', branches: ['GDL-NTE'] },
];

async function main(): Promise<void> {
  const passwordHash = await hash(password!, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });

  const branchIds = new Map<string, string>();
  for (const branch of BRANCHES) {
    const { id } = await prisma.branch.upsert({
      where: { code: branch.code },
      update: {},
      create: branch,
      select: { id: true },
    });
    branchIds.set(branch.code, id);
  }

  for (const user of USERS) {
    const { id: userId } = await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      create: { email: user.email, fullName: user.fullName, role: user.role, passwordHash },
      select: { id: true },
    });

    for (const code of user.branches) {
      const branchId = branchIds.get(code)!;
      const active = await prisma.userBranch.count({ where: { userId, branchId, endedAt: null } });
      if (active === 0) await prisma.userBranch.create({ data: { userId, branchId } });
    }
  }

  console.log(`Seeded ${BRANCHES.length} branches and ${USERS.length} users.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
