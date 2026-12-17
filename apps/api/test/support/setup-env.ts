import { randomBytes } from 'node:crypto';
import { inject } from 'vitest';

// Runs in each test worker before the test file: the app reads these at startup.
process.env.DATABASE_URL = inject('databaseUrl');
process.env.JWT_SECRET = randomBytes(48).toString('base64url');
