import { Inject, Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { conflict, forbidden, notFound, unprocessable } from '../../common/application-error.js';
import type { AuthenticatedUser } from '../../auth/authenticated-user.js';
import { BranchesService } from '../../branches/branches.service.js';
import { UsersService } from '../../users/users.service.js';
import {
  DELIVERIES_REPOSITORY,
  type DeliveriesRepository,
  type DeliveryRecord,
  type DeliveryScope,
  type ListOptions,
} from '../domain/deliveries.repository.js';
import { nextStatus } from '../domain/delivery-state-machine.js';

export interface CreateDeliveryInput {
  originBranchId: string;
  recipientName: string;
  destinationAddress: string;
  promisedAt: Date;
}

const CONCURRENT_CHANGE = 'The delivery was changed by someone else. Reload it and try again.';
const TRACKING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I

@Injectable()
export class DeliveriesService {
  constructor(
    @Inject(DELIVERIES_REPOSITORY) private readonly deliveries: DeliveriesRepository,
    private readonly branches: BranchesService,
    private readonly users: UsersService,
  ) {}

  async create(actor: AuthenticatedUser, input: CreateDeliveryInput): Promise<DeliveryRecord> {
    if (!actor.branchIds.includes(input.originBranchId)) {
      throw forbidden('You can only create deliveries for your own branches');
    }
    if (input.promisedAt.getTime() <= Date.now()) {
      throw unprocessable('promisedAt must be in the future');
    }

    // A collision of the random code is very unlikely; the unique index detects it.
    for (let attempt = 0; attempt < 3; attempt++) {
      const created = await this.deliveries.create({
        ...input,
        trackingCode: generateTrackingCode(),
        createdById: actor.id,
      });
      if (created) return created;
    }
    throw conflict('Could not generate a unique tracking code; try again');
  }

  list(actor: AuthenticatedUser, options: ListOptions): Promise<DeliveryRecord[]> {
    return this.deliveries.list(scopeOf(actor), options);
  }

  async get(actor: AuthenticatedUser, id: string): Promise<DeliveryRecord> {
    const delivery = await this.deliveries.findById(id, scopeOf(actor));
    if (!delivery) throw notFound('Delivery not found');
    return delivery;
  }

  /** Assigns a PENDING delivery, or reassigns an ASSIGNED one to another driver. */
  async assign(
    actor: AuthenticatedUser,
    id: string,
    driverId: string,
    expectedVersion: number,
  ): Promise<DeliveryRecord> {
    const delivery = await this.get(actor, id);
    assertVersion(delivery, expectedVersion);
    const reassign = delivery.status === 'ASSIGNED';
    const to = nextStatus(reassign ? 'reassign' : 'assign', delivery.status);

    if (reassign && delivery.activeDriverId === driverId) {
      throw unprocessable('The delivery is already assigned to that driver');
    }
    await this.assertEligibleDriver(driverId, delivery.originBranchId);

    const updated = await this.deliveries.applyTransition({
      deliveryId: id,
      expectedVersion,
      from: delivery.status,
      to,
      at: new Date(),
      closeActiveAssignment: reassign,
      openAssignment: { driverId, assignedById: actor.id },
    });
    if (!updated) throw conflict(CONCURRENT_CHANGE);
    return updated;
  }

  start(actor: AuthenticatedUser, id: string, expectedVersion: number): Promise<DeliveryRecord> {
    return this.driverTransition(actor, id, expectedVersion, 'start', false);
  }

  deliver(actor: AuthenticatedUser, id: string, expectedVersion: number): Promise<DeliveryRecord> {
    return this.driverTransition(actor, id, expectedVersion, 'deliver', true);
  }

  private async driverTransition(
    actor: AuthenticatedUser,
    id: string,
    expectedVersion: number,
    action: 'start' | 'deliver',
    closeActiveAssignment: boolean,
  ): Promise<DeliveryRecord> {
    const delivery = await this.get(actor, id);
    assertVersion(delivery, expectedVersion);
    // A driver may see deliveries that were reassigned away, but only acts on the active one.
    if (delivery.activeDriverId !== actor.id) {
      throw forbidden('Only the assigned driver can update this delivery');
    }
    const to = nextStatus(action, delivery.status);

    const updated = await this.deliveries.applyTransition({
      deliveryId: id,
      expectedVersion,
      from: delivery.status,
      to,
      at: new Date(),
      closeActiveAssignment,
    });
    if (!updated) throw conflict(CONCURRENT_CHANGE);
    return updated;
  }

  private async assertEligibleDriver(driverId: string, branchId: string): Promise<void> {
    const [driver] = await this.users.findActiveDrivers([driverId]);
    const member = driver ? await this.branches.isActiveMember(driverId, branchId) : false;
    if (!driver || !member) {
      throw unprocessable("The driver must be an active driver of the delivery's branch");
    }
  }
}

/**
 * Fast fail for stale reads, so they always answer 409 before any business validation.
 * Not the guarantee: the conditional UPDATE in the repository is (ADR 0003).
 */
function assertVersion(delivery: DeliveryRecord, expectedVersion: number): void {
  if (delivery.version !== expectedVersion) throw conflict(CONCURRENT_CHANGE);
}

function scopeOf(actor: AuthenticatedUser): DeliveryScope {
  switch (actor.role) {
    case 'ADMIN':
      return { kind: 'all' };
    case 'COORDINATOR':
      return { kind: 'branches', branchIds: actor.branchIds };
    case 'DRIVER':
      return { kind: 'driver', driverId: actor.id };
  }
}

function generateTrackingCode(): string {
  let code = '';
  for (let i = 0; i < 10; i++) code += TRACKING_ALPHABET[randomInt(TRACKING_ALPHABET.length)];
  return `LMP-${code}`;
}
