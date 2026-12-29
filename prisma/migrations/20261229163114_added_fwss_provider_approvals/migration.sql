-- AlterTable
ALTER TABLE "fwss_storage_provider" ADD COLUMN "approvedAtBlock" BIGINT;

-- CreateTable
CREATE TABLE "fwss_storage_provider_approval" (
    "id" BIGSERIAL NOT NULL,
    "providerId" BIGINT NOT NULL,
    "approvedAtBlock" BIGINT NOT NULL,
    "unapprovedAtBlock" BIGINT,

    CONSTRAINT "fwss_storage_provider_approval_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fwss_storage_provider_approval_providerId_approvedAtBlock_idx" ON "fwss_storage_provider_approval"("providerId", "approvedAtBlock");

-- CreateIndex
CREATE INDEX "fwss_storage_provider_approval_approvedAtBlock_idx" ON "fwss_storage_provider_approval"("approvedAtBlock");

CREATE UNIQUE INDEX "fwss_active_provider_approval"
ON "fwss_storage_provider_approval" ("providerId")
WHERE "unapprovedAtBlock" IS NULL;
