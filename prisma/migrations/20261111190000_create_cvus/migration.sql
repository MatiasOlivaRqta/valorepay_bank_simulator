CREATE TYPE "Bank" AS ENUM ('A', 'B');
CREATE TYPE "PersonType" AS ENUM ('F', 'J');

CREATE TABLE "cvus" (
    "id" UUID NOT NULL,
    "bank" "Bank" NOT NULL,
    "cvu" VARCHAR(22) NOT NULL,
    "psp_code" VARCHAR(4) NOT NULL,
    "owner_name" VARCHAR(100) NOT NULL,
    "cuit" VARCHAR(11) NOT NULL,
    "person_type" "PersonType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cvus_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cvus_cvu_key" ON "cvus"("cvu");
