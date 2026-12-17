import { describe, expect, it } from 'vitest';
import { ApplicationError } from '../../common/application-error.js';
import {
  DELIVERY_STATUSES,
  type DeliveryAction,
  type DeliveryStatus,
  canApply,
  isFinal,
  nextStatus,
} from './delivery-state-machine.js';

// Written independently from the implementation (copied from the design doc),
// so a wrong rule in the code cannot make its own test pass.
const ALLOWED: ReadonlyArray<[DeliveryAction, DeliveryStatus, DeliveryStatus]> = [
  ['assign', 'PENDING', 'ASSIGNED'],
  ['reassign', 'ASSIGNED', 'ASSIGNED'],
  ['unassign', 'ASSIGNED', 'PENDING'],
  ['start', 'ASSIGNED', 'IN_TRANSIT'],
  ['deliver', 'IN_TRANSIT', 'DELIVERED'],
  ['fail', 'IN_TRANSIT', 'FAILED'],
  ['retry', 'FAILED', 'PENDING'],
  ['cancel', 'PENDING', 'CANCELLED'],
  ['cancel', 'ASSIGNED', 'CANCELLED'],
  ['cancel', 'IN_TRANSIT', 'CANCELLED'],
];

const ACTIONS: readonly DeliveryAction[] = [
  'assign',
  'reassign',
  'unassign',
  'start',
  'deliver',
  'fail',
  'retry',
  'cancel',
];

const isAllowed = (action: DeliveryAction, from: DeliveryStatus) =>
  ALLOWED.some(([a, f]) => a === action && f === from);

const FORBIDDEN = ACTIONS.flatMap((action) =>
  DELIVERY_STATUSES.filter((from) => !isAllowed(action, from)).map(
    (from) => [action, from] as const,
  ),
);

describe('delivery state machine', () => {
  it.each(ALLOWED)('%s from %s goes to %s', (action, from, to) => {
    expect(canApply(action, from)).toBe(true);
    expect(nextStatus(action, from)).toBe(to);
  });

  it.each(FORBIDDEN)('rejects %s from %s with a conflict', (action, from) => {
    expect(canApply(action, from)).toBe(false);
    expect(() => nextStatus(action, from)).toThrow(ApplicationError);
    try {
      nextStatus(action, from);
    } catch (error) {
      expect((error as ApplicationError).kind).toBe('conflict');
    }
  });

  it('covers every action and status combination', () => {
    expect(ALLOWED.length + FORBIDDEN.length).toBe(ACTIONS.length * DELIVERY_STATUSES.length);
  });

  it('treats only DELIVERED and CANCELLED as final', () => {
    expect(DELIVERY_STATUSES.filter(isFinal)).toEqual(['DELIVERED', 'CANCELLED']);
  });

  it('allows no action at all from a final status', () => {
    for (const status of DELIVERY_STATUSES.filter(isFinal)) {
      expect(ACTIONS.filter((action) => canApply(action, status))).toEqual([]);
    }
  });
});
