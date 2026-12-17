export const APP_CONFIG = Symbol('APP_CONFIG');

export interface AppConfig {
  port: number;
  databaseUrl: string;
  webOrigin: string;
  jwt: {
    secret: string;
    issuer: string;
    audience: string;
    accessTokenTtlSeconds: number;
  };
}

/**
 * Reads and validates configuration once, at startup.
 * Fails fast with every problem listed instead of failing later on first use.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const errors: string[] = [];

  const required = (name: string): string => {
    const value = env[name];
    if (!value) errors.push(`${name} is required`);
    return value ?? '';
  };

  const integer = (name: string, fallback: number): number => {
    const raw = env[name];
    if (raw === undefined || raw === '') return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value <= 0) errors.push(`${name} must be a positive integer`);
    return value;
  };

  const databaseUrl = required('DATABASE_URL');
  const secret = required('JWT_SECRET');
  if (secret && secret.length < 32) errors.push('JWT_SECRET must be at least 32 characters');

  const config: AppConfig = {
    port: integer('API_PORT', 3001),
    databaseUrl,
    webOrigin: env.WEB_ORIGIN ?? 'http://localhost:3000',
    jwt: {
      secret,
      issuer: env.JWT_ISSUER ?? 'logistics-api',
      audience: env.JWT_AUDIENCE ?? 'logistics-web',
      accessTokenTtlSeconds: integer('JWT_ACCESS_TTL_SECONDS', 900),
    },
  };

  if (config.jwt.accessTokenTtlSeconds > 900) {
    errors.push('JWT_ACCESS_TTL_SECONDS must be at most 900 (15 min, ADR 0005)');
  }

  if (errors.length > 0) {
    throw new Error(`Invalid configuration:\n- ${errors.join('\n- ')}`);
  }
  return config;
}
