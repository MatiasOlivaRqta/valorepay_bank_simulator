ALTER TABLE "cvus" ADD COLUMN "alias" VARCHAR(20);
CREATE UNIQUE INDEX "cvus_alias_key" ON "cvus"("alias");
