import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { isUniqueViolation } from '../../prisma/prisma-errors.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  DeliveriesRepository,
  DeliveryRecord,
  DeliveryScope,
  ListOptions,
  NewDelivery,
  TransitionCommand,
} from '../domain/deliveries.repository.js';
import type { DeliveryStatus } from '../domain/delivery-state-machine.js';

const SELECT = {
  id: true,
  trackingCode: true,
  originBranchId: true,
  status: true,
  version: true,
  recipientName: true,
  destinationAddress: true,
  promisedAt: true,
  createdAt: true,
  assignedAt: true,
  inTransitAt: true,
  deliveredAt: true,
  assignments: { where: { endedAt: null }, select: { driverId: true }, take: 1 },
} satisfies Prisma.DeliverySelect;

type Row = Prisma.DeliveryGetPayload<{ select: typeof SELECT }>;

const toRecord = ({ assignments, ...row }: Row): DeliveryRecord => ({
  ...row,
  activeDriverId: assignments[0]?.driverId ?? null,
});

function scopeWhere(scope: DeliveryScope): Prisma.DeliveryWhereInput {
  switch (scope.kind) {
    case 'all':
      return {};
    case 'branches':
      return { originBranchId: { in: [...scope.branchIds] } };
    case 'driver':
      return { assignments: { some: { driverId: scope.driverId } } };
  }
}

/** Timestamp column set when a delivery reaches each status (enforced by a CHECK). */
function reachedAt(status: DeliveryStatus, at: Date): Prisma.DeliveryUpdateManyMutationInput {
  switch (status) {
    case 'ASSIGNED':
      return { assignedAt: at };
    case 'IN_TRANSIT':
      return { inTransitAt: at };
    case 'DELIVERED':
      return { deliveredAt: at };
    case 'FAILED':
      return { failedAt: at };
    case 'CANCELLED':
      return { cancelledAt: at };
    case 'PENDING':
      return {};
  }
}

@Injectable()
export class PrismaDeliveriesRepository implements DeliveriesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: NewDelivery): Promise<DeliveryRecord | null> {
    try {
      return toRecord(await this.prisma.delivery.create({ data: input, select: SELECT }));
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  async list(scope: DeliveryScope, options: ListOptions): Promise<DeliveryRecord[]> {
    const rows = await this.prisma.delivery.findMany({
      where: { ...scopeWhere(scope), ...(options.status ? { status: options.status } : {}) },
      select: SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: options.limit,
      skip: options.offset,
    });
    return rows.map(toRecord);
  }

  async findById(id: string, scope: DeliveryScope): Promise<DeliveryRecord | null> {
    const row = await this.prisma.delivery.findFirst({
      where: { id, ...scopeWhere(scope) },
      select: SELECT,
    });
    return row ? toRecord(row) : null;
  }

  async applyTransition(command: TransitionCommand): Promise<DeliveryRecord | null> {
    const { deliveryId, expectedVersion, from, to, at } = command;
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Conditional update: only one concurrent caller can match status + version.
        // The row lock it takes makes the others wait and then match 0 rows (ADR 0003).
        const { count } = await tx.delivery.updateMany({
          where: { id: deliveryId, status: from, version: expectedVersion },
          data: { status: to, version: { increment: 1 }, ...reachedAt(to, at) },
        });
        if (count === 0) return null;

        if (command.closeActiveAssignment) {
          await tx.deliveryAssignment.updateMany({
            where: { deliveryId, endedAt: null },
            data: { endedAt: at },
          });
        }
        if (command.openAssignment) {
          // Second barrier: partial unique index on (delivery_id) WHERE ended_at IS NULL.
          await tx.deliveryAssignment.create({
            data: { deliveryId, startedAt: at, ...command.openAssignment },
          });
        }

        return toRecord(
          await tx.delivery.findUniqueOrThrow({ where: { id: deliveryId }, select: SELECT }),
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }
}
