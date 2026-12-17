import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ApplicationErrorFilter } from './common/application-error.filter.js';

/**
 * Global configuration shared by main.ts and the e2e tests,
 * so tests run against the same pipeline as production.
 */
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new ApplicationErrorFilter());
}
