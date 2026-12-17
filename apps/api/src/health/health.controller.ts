import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';

export interface HealthResponse {
  status: 'ok';
}

/**
 * Liveness probe: answers if the process is up.
 * Readiness (Postgres and Redis reachable) is added when those connections exist.
 */
@Public()
@Controller('health')
export class HealthController {
  @Get()
  check(): HealthResponse {
    return { status: 'ok' };
  }
}
