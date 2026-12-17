import { afterAll, beforeAll, describe, it } from 'vitest';
import { createTestApp, type TestContext } from './support/test-app.js';

describe('GET /health (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('is public and returns 200 with status ok', async () => {
    await ctx.http().get('/health').expect(200).expect({ status: 'ok' });
  });

  it('returns 404 for unknown routes (guards only run on matched routes)', async () => {
    await ctx.http().get('/does-not-exist').expect(404);
  });
});
