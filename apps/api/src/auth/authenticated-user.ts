import type { Request } from 'express';
import type { Role } from '../common/role.js';

/**
 * The actor of a request. Loaded from the database on every request (not trusted from
 * the token), so deactivation and branch changes take effect immediately.
 */
export interface AuthenticatedUser {
  id: string;
  fullName: string;
  role: Role;
  branchIds: string[];
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export interface AccessTokenPayload {
  sub: string;
  role: Role;
  /** users.token_version at issue time (ADR 0005). */
  tv: number;
}
