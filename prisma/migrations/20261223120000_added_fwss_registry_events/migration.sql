-- CreateTable
CREATE TABLE "fwss_storage_provider" (
    "providerId" BIGINT NOT NULL,
    "serviceProvider" TEXT NOT NULL,
    "payee" TEXT NOT NULL,
    "registeredAtBlock" BIGINT NOT NULL,
    "removedAtBlock" BIGINT,

    CONSTRAINT "fwss_storage_provider_pkey" PRIMARY KEY ("providerId")
);

-- CreateTable
CREATE TABLE "fwss_storage_provider_product" (
    "id" BIGSERIAL NOT NULL,
    "providerId" BIGINT NOT NULL,
    "productType" INTEGER NOT NULL,
    "addedAtBlock" BIGINT NOT NULL,
    "removedAtBlock" BIGINT,

    CONSTRAINT "fwss_storage_provider_product_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fwss_storage_provider_registeredAtBlock_idx" ON "fwss_storage_provider"("registeredAtBlock");

-- CreateIndex
CREATE INDEX "fwss_storage_provider_product_providerId_productType_idx" ON "fwss_storage_provider_product"("providerId", "productType");

-- CreateIndex
CREATE INDEX "fwss_storage_provider_product_productType_addedAtBlock_idx" ON "fwss_storage_provider_product"("productType", "addedAtBlock");

-- AddForeignKey
ALTER TABLE "fwss_storage_provider_product" ADD CONSTRAINT "fwss_storage_provider_product_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "fwss_storage_provider"("providerId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Only one open interval per provider and product type.
CREATE UNIQUE INDEX "fwss_active_provider_product"
ON "fwss_storage_provider_product" ("providerId", "productType")
WHERE "removedAtBlock" IS NULL;
