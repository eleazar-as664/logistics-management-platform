import { SetMetadata } from '@nestjs/common';
import type { Role } from '../common/role.js';

export const ROLES = 'auth:roles';

/** Restricts a route (or controller) to the given roles. Ownership rules are checked on top. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
