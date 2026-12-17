import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { PasswordHasher } from '../../src/auth/password-hasher.js';
import type { Role } from '../../src/common/role.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';

export const PASSWORD = 'correct horse battery staple';

export interface TestContext {
  app: INestApplication<App>;
  prisma: PrismaService;
  http: () => ReturnType<typeof request>;
}

export async function createTestApp(): Promise<TestContext> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService), http: () => request(app.getHttpServer()) };
}

/** Each test file starts from empty tables (files run one at a time). */
export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$executeRaw`TRUNCATE delivery_assignments, deliveries, user_branches, users, branches CASCADE`;
}

let counter = 0;
const unique = (prefix: string) => `${prefix}-${process.pid}-${++counter}`;

export async function createBranch(prisma: PrismaService): Promise<string> {
  const code = unique('BR');
  const branch = await prisma.branch.create({
    data: { code, name: `Branch ${code}`, address: 'Fictional street 1' },
  });
  return branch.id;
}

let passwordHash: string | undefined;

export async function createUser(
  ctx: TestContext,
  role: Role,
  branchIds: string[] = [],
): Promise<{ id: string; email: string }> {
  passwordHash ??= await ctx.app.get(PasswordHasher).hash(PASSWORD);
  const email = `${unique(role.toLowerCase())}@example.test`;
  const user = await ctx.prisma.user.create({
    data: {
      email,
      fullName: `Test ${role}`,
      role,
      passwordHash,
      branches: { create: branchIds.map((branchId) => ({ branchId })) },
    },
  });
  return { id: user.id, email };
}

export async function login(ctx: TestContext, email: string): Promise<string> {
  const response = await ctx.http().post('/auth/login').send({ email, password: PASSWORD });
  if (response.status !== 200) throw new Error(`Login failed: ${response.status}`);
  return (response.body as { accessToken: string }).accessToken;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export function futureDate(days = 3): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}
