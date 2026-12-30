BEGIN;

ALTER TABLE "fwss_storage_provider" RENAME COLUMN "providerId" TO "fwssProviderId";
ALTER TABLE "fwss_storage_provider_product" RENAME COLUMN "providerId" TO "fwssProviderId";
ALTER TABLE "fwss_storage_provider_approval" RENAME COLUMN "providerId" TO "fwssProviderId";

ALTER TABLE "fwss_storage_provider_product"
    RENAME CONSTRAINT "fwss_storage_provider_product_providerId_fkey"
    TO "fwss_storage_provider_product_fwssProviderId_fkey";

ALTER INDEX "fwss_storage_provider_product_providerId_productType_idx"
    RENAME TO "fwss_storage_provider_product_fwssProviderId_productType_idx";
ALTER INDEX "fwss_storage_provider_approval_providerId_approvedAtBlock_idx"
    RENAME TO "fwss_storage_provider_approval_fwssProviderId_approvedAtBlo_idx";

COMMIT;
