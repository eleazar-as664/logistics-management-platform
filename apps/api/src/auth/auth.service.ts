import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { unauthorized } from '../common/application-error.js';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { BranchesService } from '../branches/branches.service.js';
import { UsersService } from '../users/users.service.js';
import type { AccessTokenPayload, AuthenticatedUser } from './authenticated-user.js';
import { PasswordHasher } from './password-hasher.js';

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: { id: string; fullName: string; role: AuthenticatedUser['role'] };
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly jwt: JwtService,
    private readonly users: UsersService,
    private readonly branches: BranchesService,
    private readonly hasher: PasswordHasher,
  ) {}

  async login(email: string, password: string): Promise<LoginResult> {
    const user = await this.users.findCredentialsByEmail(email);
    const valid = user
      ? await this.hasher.verify(user.passwordHash, password)
      : await this.hasher.verifyAgainstDummy(password);

    // Same message and similar timing whether the email exists or the password is wrong.
    if (!user || !valid) throw unauthorized('Invalid email or password');

    const payload: AccessTokenPayload = { sub: user.id, role: user.role, tv: user.tokenVersion };
    const { secret, issuer, audience, accessTokenTtlSeconds } = this.config.jwt;
    const accessToken = await this.jwt.signAsync(payload, {
      secret,
      algorithm: 'HS256',
      issuer,
      audience,
      expiresIn: accessTokenTtlSeconds,
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: accessTokenTtlSeconds,
      user: { id: user.id, fullName: user.fullName, role: user.role },
    };
  }

  /** Verifies the token and loads the current state of its user. Null means "not authenticated". */
  async authenticate(token: string): Promise<AuthenticatedUser | null> {
    const { secret, issuer, audience } = this.config.jwt;
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        secret,
        algorithms: ['HS256'],
        issuer,
        audience,
      });
    } catch {
      return null;
    }

    const user = await this.users.findActiveById(payload.sub);
    // Deactivated user, or role/branches changed since the token was issued.
    if (!user || user.tokenVersion !== payload.tv) return null;

    return {
      id: user.id,
      fullName: user.fullName,
      role: user.role,
      branchIds: await this.branches.activeBranchIdsOf(user.id),
    };
  }
}
