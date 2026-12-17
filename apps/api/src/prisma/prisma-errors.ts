import { Prisma } from '../generated/prisma/client.js';

/** P2002: a unique constraint (or unique index, including partial ones) was violated. */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
