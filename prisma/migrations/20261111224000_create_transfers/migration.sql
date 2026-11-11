CREATE TYPE "TransferStatus" AS ENUM ('COMPLETED');

CREATE TABLE "collection_accounts" (
    "id" UUID NOT NULL,
    "bank" "Bank" NOT NULL,
    "balance" BIGINT NOT NULL,
    CONSTRAINT "collection_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "collection_accounts_bank_key" ON "collection_accounts"("bank");

CREATE TABLE "transfers" (
    "id" UUID NOT NULL,
    "bank" "Bank" NOT NULL,
    "origin_cvu" VARCHAR(22) NOT NULL,
    "destination_cvu" VARCHAR(22) NOT NULL,
    "destination_cuit" VARCHAR(11) NOT NULL,
    "amount" BIGINT NOT NULL,
    "concept" VARCHAR(3) NOT NULL,
    "description" VARCHAR(100),
    "status" "TransferStatus" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "transfers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL,
    "bank" "Bank" NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "request_hash" VARCHAR(64) NOT NULL,
    "response_status" INTEGER NOT NULL,
    "response_body" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "idempotency_keys_bank_key_key" ON "idempotency_keys"("bank", "key");
