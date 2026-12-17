import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bearer,
  createBranch,
  createTestApp,
  createUser,
  futureDate,
  login,
  resetDatabase,
  type TestContext,
} from './support/test-app.js';

const CONCURRENT_REQUESTS = 20;

/**
 * Mandatory race test (agent rules, ADR 0003): N simultaneous assignments of the same
 * delivery, all with the version they read → exactly one succeeds, the rest get 409,
 * and the database holds exactly one active assignment.
 */
describe('Concurrent assignment of the same delivery (e2e, real PostgreSQL)', () => {
  let ctx: TestContext;
  let coordinator: string;
  let branchId: string;
  let driverIds: string[];

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDatabase(ctx.prisma);
    branchId = await createBranch(ctx.prisma);
    coordinator = await login(ctx, (await createUser(ctx, 'COORDINATOR', [branchId])).email);
    driverIds = await Promise.all(
      Array.from({ length: 4 }, async () => (await createUser(ctx, 'DRIVER', [branchId])).id),
    );
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it.each([1, 2, 3])('exactly one of %#-th batch of concurrent assignments wins', async () => {
    const created = await ctx
      .http()
      .post('/deliveries')
      .set(bearer(coordinator))
      .send({
        originBranchId: branchId,
        recipientName: 'Fictional Recipient',
        destinationAddress: 'Fictional Address 123',
        promisedAt: futureDate(),
      })
      .expect(201);
    const deliveryId = (created.body as { id: string }).id;

    const responses = await Promise.all(
      Array.from({ length: CONCURRENT_REQUESTS }, (_, i) =>
        ctx
          .http()
          .post(`/deliveries/${deliveryId}/assign`)
          .set(bearer(coordinator))
          // Different drivers, so the losers are not rejected for "same driver" reasons.
          .send({ driverId: driverIds[i % driverIds.length], version: 0 }),
      ),
    );

    const statuses = responses.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(CONCURRENT_REQUESTS - 1);

    const delivery = await ctx.prisma.delivery.findUniqueOrThrow({ where: { id: deliveryId } });
    expect(delivery).toMatchObject({ status: 'ASSIGNED', version: 1 });

    const active = await ctx.prisma.deliveryAssignment.findMany({
      where: { deliveryId, endedAt: null },
    });
    expect(active).toHaveLength(1);
    const winner = responses.find((r) => r.status === 200)!.body as { activeDriverId: string };
    expect(active[0]!.driverId).toBe(winner.activeDriverId);
  });

  it('the partial unique index rejects a second active assignment even without the app', async () => {
    const delivery = await ctx.prisma.delivery.create({
      data: {
        trackingCode: 'LMP-RAWINDEX01',
        originBranchId: branchId,
        recipientName: 'x',
        destinationAddress: 'y',
        promisedAt: new Date(futureDate()),
        createdById: driverIds[0]!,
      },
    });
    await ctx.prisma.deliveryAssignment.create({
      data: { deliveryId: delivery.id, driverId: driverIds[0]!, assignedById: driverIds[0]! },
    });

    await expect(
      ctx.prisma.deliveryAssignment.create({
        data: { deliveryId: delivery.id, driverId: driverIds[1]!, assignedById: driverIds[0]! },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('the CHECK constraints reject inconsistent rows even without the app', async () => {
    await expect(
      ctx.prisma.delivery.create({
        data: {
          trackingCode: 'LMP-RAWCHECK01',
          originBranchId: branchId,
          recipientName: 'x',
          destinationAddress: 'y',
          promisedAt: new Date(futureDate()),
          createdById: driverIds[0]!,
          status: 'FAILED', // no failure_reason, no failed_at
        },
      }),
    ).rejects.toThrow(/deliveries_failure_reason_chk|deliveries_status_timestamps_chk|check/i);
  });
});
