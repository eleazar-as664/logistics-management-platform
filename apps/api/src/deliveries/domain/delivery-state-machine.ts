import { conflict } from '../../common/application-error.js';

/**
 * Delivery state machine (docs/architecture/delivery-state-machine.md).
 * Pure domain code: no framework or persistence imports. Who may perform each action
 * is an authorization concern handled at the edge (@Roles + ownership checks).
 */
export const DELIVERY_STATUSES = [
  'PENDING',
  'ASSIGNED',
  'IN_TRANSIT',
  'DELIVERED',
  'FAILED',
  'CANCELLED',
] as const;

export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export type DeliveryAction =
  'assign' | 'reassign' | 'unassign' | 'start' | 'deliver' | 'fail' | 'retry' | 'cancel';

interface TransitionRule {
  readonly from: readonly DeliveryStatus[];
  readonly to: DeliveryStatus;
}

const TRANSITIONS: Readonly<Record<DeliveryAction, TransitionRule>> = {
  assign: { from: ['PENDING'], to: 'ASSIGNED' },
  reassign: { from: ['ASSIGNED'], to: 'ASSIGNED' },
  unassign: { from: ['ASSIGNED'], to: 'PENDING' },
  start: { from: ['ASSIGNED'], to: 'IN_TRANSIT' },
  deliver: { from: ['IN_TRANSIT'], to: 'DELIVERED' },
  fail: { from: ['IN_TRANSIT'], to: 'FAILED' },
  retry: { from: ['FAILED'], to: 'PENDING' },
  cancel: { from: ['PENDING', 'ASSIGNED', 'IN_TRANSIT'], to: 'CANCELLED' },
};

export function canApply(action: DeliveryAction, current: DeliveryStatus): boolean {
  return TRANSITIONS[action].from.includes(current);
}

/** Returns the target status, or throws a conflict if the action is not allowed from `current`. */
export function nextStatus(action: DeliveryAction, current: DeliveryStatus): DeliveryStatus {
  if (!canApply(action, current)) {
    throw conflict(`Cannot ${action} a delivery in status ${current}`);
  }
  return TRANSITIONS[action].to;
}

export function isFinal(status: DeliveryStatus): boolean {
  return status === 'DELIVERED' || status === 'CANCELLED';
}
