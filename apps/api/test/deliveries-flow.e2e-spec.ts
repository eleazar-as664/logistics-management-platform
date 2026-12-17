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

interface Delivery {
  id: string;
  status: string;
  version: number;
  activeDriverId: string | null;
}

describe('Vertical slice: login → create → assign → start → deliver (e2e)', () => {
  let ctx: TestContext;
  let branchA: string;
  let branchB: string;
  let coordinatorA: string;
  let coordinatorB: string;
  let driverA: { id: string; token: string };
  let otherDriverA: { id: string; token: string };
  let driverB: { id: string; token: string };

  const newDelivery = async (token = coordinatorA, originBranchId = branchA) => {
    const response = await ctx
      .http()
      .post('/deliveries')
      .set(bearer(token))
      .send({
        originBranchId,
        recipientName: 'Fictional Recipient',
        destinationAddress: 'Fictional Address 123',
        promisedAt: futureDate(),
      })
      .expect(201);
    return response.body as Delivery;
  };

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDatabase(ctx.prisma);

    branchA = await createBranch(ctx.prisma);
    branchB = await createBranch(ctx.prisma);
    coordinatorA = await login(ctx, (await createUser(ctx, 'COORDINATOR', [branchA])).email);
    coordinatorB = await login(ctx, (await createUser(ctx, 'COORDINATOR', [branchB])).email);

    const driver = async (branchId: string) => {
      const user = await createUser(ctx, 'DRIVER', [branchId]);
      return { id: user.id, token: await login(ctx, user.email) };
    };
    driverA = await driver(branchA);
    otherDriverA = await driver(branchA);
    driverB = await driver(branchB);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('runs the whole happy path with optimistic versions', async () => {
    const created = await newDelivery();
    expect(created).toMatchObject({ status: 'PENDING', version: 0, activeDriverId: null });

    const assigned = await ctx
      .http()
      .post(`/deliveries/${created.id}/assign`)
      .set(bearer(coordinatorA))
      .send({ driverId: driverA.id, version: 0 })
      .expect(200);
    expect(assigned.body).toMatchObject({
      status: 'ASSIGNED',
      version: 1,
      activeDriverId: driverA.id,
    });

    const started = await ctx
      .http()
      .post(`/deliveries/${created.id}/start`)
      .set(bearer(driverA.token))
      .send({ version: 1 })
      .expect(200);
    expect(started.body).toMatchObject({ status: 'IN_TRANSIT', version: 2 });

    const delivered = await ctx
      .http()
      .post(`/deliveries/${created.id}/deliver`)
      .set(bearer(driverA.token))
      .send({ version: 2 })
      .expect(200);
    expect(delivered.body).toMatchObject({ status: 'DELIVERED', version: 3, activeDriverId: null });

    // The driver still sees the delivery in their history.
    const mine = await ctx.http().get('/deliveries').set(bearer(driverA.token)).expect(200);
    expect((mine.body as Delivery[]).map((d) => d.id)).toContain(created.id);
  });

  describe('authentication', () => {
    it('rejects requests without a token (401)', async () => {
      await ctx.http().get('/deliveries').expect(401);
    });

    it('rejects a tampered token (401)', async () => {
      await ctx
        .http()
        .get('/deliveries')
        .set(bearer(`${coordinatorA}x`))
        .expect(401);
    });

    it('answers the same for an unknown email and a wrong password', async () => {
      const unknown = await ctx
        .http()
        .post('/auth/login')
        .send({ email: 'nobody@example.test', password: 'whatever' })
        .expect(401);
      const user = await createUser(ctx, 'DRIVER', [branchA]);
      const wrong = await ctx
        .http()
        .post('/auth/login')
        .send({ email: user.email, password: 'wrong password' })
        .expect(401);
      expect(unknown.body).toEqual(wrong.body);
    });

    it('rejects fields that are not in the DTO (400)', async () => {
      await ctx
        .http()
        .post('/auth/login')
        .send({ email: 'a@example.test', password: 'x', role: 'ADMIN' })
        .expect(400);
    });

    it('invalidates tokens of a deactivated user immediately', async () => {
      const user = await createUser(ctx, 'DRIVER', [branchA]);
      const token = await login(ctx, user.email);
      await ctx.http().get('/deliveries').set(bearer(token)).expect(200);

      await ctx.prisma.user.update({ where: { id: user.id }, data: { deactivatedAt: new Date() } });
      await ctx.http().get('/deliveries').set(bearer(token)).expect(401);
    });

    it('invalidates tokens issued before a token_version change', async () => {
      const user = await createUser(ctx, 'COORDINATOR', [branchA]);
      const token = await login(ctx, user.email);
      await ctx.prisma.user.update({
        where: { id: user.id },
        data: { tokenVersion: { increment: 1 } },
      });
      await ctx.http().get('/deliveries').set(bearer(token)).expect(401);
    });
  });

  describe('authorization and ownership', () => {
    it('forbids drivers from creating deliveries (403)', async () => {
      await ctx
        .http()
        .post('/deliveries')
        .set(bearer(driverA.token))
        .send({
          originBranchId: branchA,
          recipientName: 'x',
          destinationAddress: 'y',
          promisedAt: futureDate(),
        })
        .expect(403);
    });

    it('forbids creating deliveries for a branch the coordinator does not belong to (403)', async () => {
      await ctx
        .http()
        .post('/deliveries')
        .set(bearer(coordinatorA))
        .send({
          originBranchId: branchB,
          recipientName: 'x',
          destinationAddress: 'y',
          promisedAt: futureDate(),
        })
        .expect(403);
    });

    it("hides another branch's delivery from a coordinator (404, not 403)", async () => {
      const delivery = await newDelivery();
      await ctx.http().get(`/deliveries/${delivery.id}`).set(bearer(coordinatorB)).expect(404);
      await ctx
        .http()
        .post(`/deliveries/${delivery.id}/assign`)
        .set(bearer(coordinatorB))
        .send({ driverId: driverB.id, version: 0 })
        .expect(404);

      const listB = await ctx.http().get('/deliveries').set(bearer(coordinatorB)).expect(200);
      expect((listB.body as Delivery[]).map((d) => d.id)).not.toContain(delivery.id);
    });

    it('hides a delivery from drivers who were never assigned to it (404)', async () => {
      const delivery = await newDelivery();
      await ctx.http().get(`/deliveries/${delivery.id}`).set(bearer(driverA.token)).expect(404);
    });

    it('rejects assigning a driver from another branch (422)', async () => {
      const delivery = await newDelivery();
      await ctx
        .http()
        .post(`/deliveries/${delivery.id}/assign`)
        .set(bearer(coordinatorA))
        .send({ driverId: driverB.id, version: 0 })
        .expect(422);
    });

    it('lets only the active driver move the delivery (403 after reassignment)', async () => {
      const delivery = await newDelivery();
      await ctx
        .http()
        .post(`/deliveries/${delivery.id}/assign`)
        .set(bearer(coordinatorA))
        .send({ driverId: driverA.id, version: 0 })
        .expect(200);
      const reassigned = await ctx
        .http()
        .post(`/deliveries/${delivery.id}/assign`)
        .set(bearer(coordinatorA))
        .send({ driverId: otherDriverA.id, version: 1 })
        .expect(200);
      expect(reassigned.body).toMatchObject({ version: 2, activeDriverId: otherDriverA.id });

      // driverA can still see it (history) but can no longer act on it.
      await ctx
        .http()
        .post(`/deliveries/${delivery.id}/start`)
        .set(bearer(driverA.token))
        .send({ version: 2 })
        .expect(403);
      await ctx
        .http()
        .post(`/deliveries/${delivery.id}/start`)
        .set(bearer(otherDriverA.token))
        .send({ version: 2 })
        .expect(200);

      const history = await ctx.prisma.deliveryAssignment.findMany({
        where: { deliveryId: delivery.id },
        orderBy: { startedAt: 'asc' },
      });
      expect(history.map((a) => [a.driverId, a.endedAt === null])).toEqual([
        [driverA.id, false],
        [otherDriverA.id, true],
      ]);
    });
  });

  describe('state machine and optimistic locking', () => {
    it('rejects a transition that is not allowed from the current status (409)', async () => {
      const delivery = await newDelivery();
      await ctx
        .http()
        .post(`/deliveries/${delivery.id}/assign`)
        .set(bearer(coordinatorA))
        .send({ driverId: driverA.id, version: 0 })
        .expect(200);
      await ctx
        .http()
        .post(`/deliveries/${delivery.id}/deliver`)
        .set(bearer(driverA.token))
        .send({ version: 1 })
        .expect(409);
    });

    it('rejects a stale version (409)', async () => {
      const delivery = await newDelivery();
      await ctx
        .http()
        .post(`/deliveries/${delivery.id}/assign`)
        .set(bearer(coordinatorA))
        .send({ driverId: driverA.id, version: 0 })
        .expect(200);
      await ctx
        .http()
        .post(`/deliveries/${delivery.id}/assign`)
        .set(bearer(coordinatorA))
        .send({ driverId: otherDriverA.id, version: 0 })
        .expect(409);
    });
  });
});
