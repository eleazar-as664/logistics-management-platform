-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('ADMIN', 'COORDINATOR', 'DRIVER');

-- CreateEnum
CREATE TYPE "delivery_status" AS ENUM ('PENDING', 'ASSIGNED', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "role" "user_role" NOT NULL,
    "token_version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deactivated_at" TIMESTAMPTZ(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branches" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deactivated_at" TIMESTAMPTZ(3),

    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_branches" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "assigned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "user_branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliveries" (
    "id" UUID NOT NULL,
    "tracking_code" TEXT NOT NULL,
    "origin_branch_id" UUID NOT NULL,
    "status" "delivery_status" NOT NULL DEFAULT 'PENDING',
    "version" INTEGER NOT NULL DEFAULT 0,
    "recipient_name" TEXT NOT NULL,
    "destination_address" TEXT NOT NULL,
    "promised_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assigned_at" TIMESTAMPTZ(3),
    "in_transit_at" TIMESTAMPTZ(3),
    "delivered_at" TIMESTAMPTZ(3),
    "failed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "failure_reason" TEXT,
    "cancel_reason" TEXT,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_assignments" (
    "id" UUID NOT NULL,
    "delivery_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "assigned_by" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "delivery_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "branches_code_key" ON "branches"("code");

-- CreateIndex
CREATE INDEX "user_branches_branch_id_idx" ON "user_branches"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_branches_active_uq" ON "user_branches"("user_id", "branch_id") WHERE (ended_at IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "deliveries_tracking_code_key" ON "deliveries"("tracking_code");

-- CreateIndex
CREATE INDEX "deliveries_origin_branch_id_status_idx" ON "deliveries"("origin_branch_id", "status");

-- CreateIndex
CREATE INDEX "deliveries_promised_at_idx" ON "deliveries"("promised_at");

-- CreateIndex
CREATE INDEX "delivery_assignments_active_driver_idx" ON "delivery_assignments"("driver_id") WHERE (ended_at IS NULL);

-- CreateIndex
CREATE INDEX "delivery_assignments_delivery_id_idx" ON "delivery_assignments"("delivery_id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_assignments_active_uq" ON "delivery_assignments"("delivery_id") WHERE (ended_at IS NULL);

-- AddForeignKey
ALTER TABLE "user_branches" ADD CONSTRAINT "user_branches_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_branches" ADD CONSTRAINT "user_branches_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_origin_branch_id_fkey" FOREIGN KEY ("origin_branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_assignments" ADD CONSTRAINT "delivery_assignments_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_assignments" ADD CONSTRAINT "delivery_assignments_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_assignments" ADD CONSTRAINT "delivery_assignments_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Hand-written: invariants Prisma cannot express in the schema (ADR 0002).
-- ---------------------------------------------------------------------------

-- Emails are compared case-insensitively: the application stores them lowercase.
ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase_chk" CHECK (email = lower(email));

ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_version_chk" CHECK (version >= 0);
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_attempt_count_chk" CHECK (attempt_count >= 0);

-- A failed or cancelled delivery must say why.
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_failure_reason_chk"
  CHECK (status <> 'FAILED' OR failure_reason IS NOT NULL);
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_cancel_reason_chk"
  CHECK (status <> 'CANCELLED' OR cancel_reason IS NOT NULL);

-- Each state carries the timestamp of when it was reached.
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_status_timestamps_chk" CHECK (
  (status <> 'ASSIGNED'   OR assigned_at   IS NOT NULL) AND
  (status <> 'IN_TRANSIT' OR in_transit_at IS NOT NULL) AND
  (status <> 'DELIVERED'  OR delivered_at  IS NOT NULL) AND
  (status <> 'FAILED'     OR failed_at     IS NOT NULL) AND
  (status <> 'CANCELLED'  OR cancelled_at  IS NOT NULL)
);

ALTER TABLE "delivery_assignments" ADD CONSTRAINT "delivery_assignments_period_chk"
  CHECK (ended_at IS NULL OR ended_at >= started_at);
ALTER TABLE "user_branches" ADD CONSTRAINT "user_branches_period_chk"
  CHECK (ended_at IS NULL OR ended_at >= assigned_at);
