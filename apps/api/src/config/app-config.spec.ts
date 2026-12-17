import { describe, expect, it } from 'vitest';
import { loadConfig } from './app-config.js';

const valid = {
  DATABASE_URL: 'postgresql://app:pw@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(32),
};

describe('loadConfig', () => {
  it('applies defaults to a minimal valid environment', () => {
    const config = loadConfig(valid);

    expect(config.port).toBe(3001);
    expect(config.jwt.accessTokenTtlSeconds).toBe(900);
  });

  it('lists every problem at once', () => {
    expect(() => loadConfig({ JWT_SECRET: 'short', API_PORT: 'abc' })).toThrow(
      /DATABASE_URL is required[\s\S]*JWT_SECRET must be at least 32[\s\S]*API_PORT must be/,
    );
  });

  it('rejects access tokens longer than 15 minutes', () => {
    expect(() => loadConfig({ ...valid, JWT_ACCESS_TTL_SECONDS: '3600' })).toThrow(/at most 900/);
  });
});
