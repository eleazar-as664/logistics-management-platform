import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { BranchesService } from '../branches/branches.service.js';
import { AuthService, type LoginResult } from './auth.service.js';
import type { AuthenticatedUser } from './authenticated-user.js';
import { CurrentUser } from './current-user.decorator.js';
import { LoginDto } from './dto/login.dto.js';
import { Public } from './public.decorator.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly branches: BranchesService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() body: LoginDto): Promise<LoginResult> {
    return this.auth.login(body.email, body.password);
  }

  @Get('me')
  async me(@CurrentUser() user: AuthenticatedUser) {
    return {
      id: user.id,
      fullName: user.fullName,
      role: user.role,
      branches: await this.branches.findByIds(user.branchIds),
    };
  }
}
