import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { notFound } from '../common/application-error.js';
import { Role } from '../common/role.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { Roles } from '../auth/roles.decorator.js';
import { UsersService } from '../users/users.service.js';
import { BranchesService } from './branches.service.js';

@Controller('branches')
export class BranchesController {
  constructor(
    private readonly branches: BranchesService,
    private readonly users: UsersService,
  ) {}

  /** Drivers a coordinator can assign deliveries of this branch to. */
  @Get(':branchId/drivers')
  @Roles(Role.COORDINATOR)
  async drivers(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('branchId', ParseUUIDPipe) branchId: string,
  ) {
    // Out-of-scope branches answer 404, so their existence is not revealed.
    if (!actor.branchIds.includes(branchId)) throw notFound();
    const memberIds = await this.branches.activeMemberIds(branchId);
    return this.users.findActiveDrivers(memberIds);
  }
}
