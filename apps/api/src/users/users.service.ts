import { Injectable } from '@nestjs/common';
import type { Role } from '../common/role.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface UserCredentials {
  id: string;
  passwordHash: string;
  role: Role;
  tokenVersion: number;
  fullName: string;
}

export interface UserSummary {
  id: string;
  fullName: string;
  role: Role;
  tokenVersion: number;
}

/** Public API of the users module: the only code that reads the `users` table. */
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Active users only: a deactivated user cannot log in. */
  findCredentialsByEmail(email: string): Promise<UserCredentials | null> {
    return this.prisma.user.findFirst({
      where: { email: email.trim().toLowerCase(), deactivatedAt: null },
      select: { id: true, passwordHash: true, role: true, tokenVersion: true, fullName: true },
    });
  }

  findActiveById(id: string): Promise<UserSummary | null> {
    return this.prisma.user.findFirst({
      where: { id, deactivatedAt: null },
      select: { id: true, fullName: true, role: true, tokenVersion: true },
    });
  }

  findActiveDrivers(ids: readonly string[]): Promise<Array<{ id: string; fullName: string }>> {
    return this.prisma.user.findMany({
      where: { id: { in: [...ids] }, role: 'DRIVER', deactivatedAt: null },
      select: { id: true, fullName: true },
      orderBy: { fullName: 'asc' },
    });
  }
}
