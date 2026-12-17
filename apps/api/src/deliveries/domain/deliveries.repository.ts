import type { DeliveryStatus } from './delivery-state-machine.js';

export const DELIVERIES_REPOSITORY = Symbol('DELIVERIES_REPOSITORY');

export interface DeliveryRecord {
  id: string;
  trackingCode: string;
  originBranchId: string;
  status: DeliveryStatus;
  version: number;
  recipientName: string;
  destinationAddress: string;
  promisedAt: Date;
  createdAt: Date;
  assignedAt: Date | null;
  inTransitAt: Date | null;
  deliveredAt: Date | null;
  /** Driver of the active assignment, if any. */
  activeDriverId: string | null;
}

/**
 * Which deliveries an actor may see. Applied inside every query, so no listing,
 * filter or lookup can forget it (ownership rules, protection against IDOR).
 */
export type DeliveryScope =
  | { kind: 'all' }
  | { kind: 'branches'; branchIds: readonly string[] }
  | { kind: 'driver'; driverId: string };

export interface NewDelivery {
  trackingCode: string;
  originBranchId: string;
  recipientName: string;
  destinationAddress: string;
  promisedAt: Date;
  createdById: string;
}

export interface TransitionCommand {
  deliveryId: string;
  /** Optimistic lock: the version the caller read (ADR 0003). */
  expectedVersion: number;
  from: DeliveryStatus;
  to: DeliveryStatus;
  at: Date;
  closeActiveAssignment?: boolean;
  openAssignment?: { driverId: string; assignedById: string };
}

export interface ListOptions {
  status?: DeliveryStatus;
  limit: number;
  offset: number;
}

export interface DeliveriesRepository {
  /** Returns null if the tracking code is already taken. */
  create(input: NewDelivery): Promise<DeliveryRecord | null>;
  list(scope: DeliveryScope, options: ListOptions): Promise<DeliveryRecord[]>;
  findById(id: string, scope: DeliveryScope): Promise<DeliveryRecord | null>;
  /**
   * Applies a state change atomically. Returns null when another operation won the race
   * (status or version changed, or an active assignment already exists).
   */
  applyTransition(command: TransitionCommand): Promise<DeliveryRecord | null>;
}
