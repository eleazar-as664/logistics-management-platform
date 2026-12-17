import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface BranchSummary {
  id: string;
  code: string;
  name: string;
}

/** Public API of the branches module: owns `branches` and `user_branches`. */
@Injectable()
export class BranchesService {
  constructor(private readonly prisma: PrismaService) {}

  async activeBranchIdsOf(userId: string): Promise<string[]> {
    const rows = await this.prisma.userBranch.findMany({
      where: { userId, endedAt: null, branch: { deactivatedAt: null } },
      select: { branchId: true },
    });
    return rows.map((row) => row.branchId);
  }

  async isActiveMember(userId: string, branchId: string): Promise<boolean> {
    const count = await this.prisma.userBranch.count({
      where: { userId, branchId, endedAt: null, branch: { deactivatedAt: null } },
    });
    return count > 0;
  }

  async activeMemberIds(branchId: string): Promise<string[]> {
    const rows = await this.prisma.userBranch.findMany({
      where: { branchId, endedAt: null },
      select: { userId: true },
    });
    return rows.map((row) => row.userId);
  }

  findByIds(ids: readonly string[]): Promise<BranchSummary[]> {
    return this.prisma.branch.findMany({
      where: { id: { in: [...ids] }, deactivatedAt: null },
      select: { id: true, code: true, name: true },
      orderBy: { code: 'asc' },
    });
  }
}
