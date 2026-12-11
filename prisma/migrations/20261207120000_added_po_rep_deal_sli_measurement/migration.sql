-- CreateTable
CREATE TABLE "po_rep_deal_sli_measurement" (
    "id" UUID NOT NULL,
    "dealId" BIGINT NOT NULL,
    "testedAt" TIMESTAMPTZ(3) NOT NULL,
    "measurementState" TEXT NOT NULL,
    "retrievabilityBps" INTEGER,
    "bandwidthMbps" INTEGER,
    "latencyMs" INTEGER,

    CONSTRAINT "po_rep_deal_sli_measurement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "po_rep_deal_sli_measurement_dealId_testedAt_idx" ON "po_rep_deal_sli_measurement"("dealId", "testedAt");

