ALTER TYPE "TransferStatus" ADD VALUE 'PENDING';

ALTER TABLE "transfers" ADD COLUMN "complete_at" TIMESTAMP(3);

CREATE INDEX "transfers_status_complete_at_idx" ON "transfers"("status", "complete_at");
