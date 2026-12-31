CREATE TABLE IF NOT EXISTS
  "Output" (
    "rev" TEXT NOT NULL PRIMARY KEY,
    "address" TEXT,
    "satoshis" BIGINT NOT NULL,
    "asm" TEXT NOT NULL,
    "isObject" BOOLEAN NOT NULL,
    "mod" TEXT,
    "previous" TEXT,
    "expHash" VARCHAR(64),
    "blockHash" VARCHAR(64),
    "blockHeight" INTEGER,
    "blockIndex" INTEGER,
    "staleSince" timestamp,
    "timestamp" timestamp default CURRENT_TIMESTAMP not null
  );

CREATE TABLE IF NOT EXISTS
  "Input" (
    "spendingInput" TEXT NOT NULL PRIMARY KEY,
    "outputSpent" TEXT NOT NULL,
    "blockHash" VARCHAR(64)
  );

CREATE TABLE IF NOT EXISTS
  "Block" (
    "hash" VARCHAR(64) NOT NULL PRIMARY KEY,
    "height" INTEGER NOT NULL,
    "previousHash" VARCHAR(64) NOT NULL
  );

CREATE TABLE IF NOT EXISTS
  "Orphan" (
    "hash" VARCHAR(64) NOT NULL PRIMARY KEY,
    "height" INTEGER NOT NULL,
    "processed" BOOLEAN NOT NULL
  );

CREATE INDEX "BlockIndex"
ON "Block"("height");

CREATE INDEX "InputBlockHashIndex"
ON "Input"("blockHash");

CREATE INDEX IF NOT EXISTS idx_input_outputSpent
ON "Input"("outputSpent");

CREATE INDEX "OutputAddressIndex"
ON "Output"("address");

CREATE INDEX "OutputPreviousIndex"
ON "Output"("previous");

CREATE INDEX IF NOT EXISTS "OutputBlockHeightIndex" 
ON "Output"("blockHeight");

CREATE INDEX IF NOT EXISTS "OutputBlockHashIndex" 
ON "Output"("blockHash");

CREATE TABLE IF NOT EXISTS
  "User" (
    "publicKey" VARCHAR(66) NOT NULL PRIMARY KEY,
    "clientTimestamp" BIGINT NOT NULL
  );

CREATE TABLE IF NOT EXISTS
  "OffChain" (
    "id" VARCHAR(64) NOT NULL PRIMARY KEY,
    "data" TEXT NOT NULL
  );

CREATE TABLE IF NOT EXISTS
  "TxStatus" (
    "blockToSync" INTEGER NOT NULL,
    "workerId" INTEGER NOT NULL PRIMARY KEY,
    "generation" UUID
  );

CREATE TABLE IF NOT EXISTS
  "BlockStatus" (
    "blockToSync" INTEGER NOT NULL PRIMARY KEY,
    "source" TEXT NOT NULL DEFAULT ''
  );

CREATE TABLE IF NOT EXISTS
  "Module" (
    "mod" TEXT NOT NULL PRIMARY KEY,
    -- JSON (not JSONB) preserves escaped NUL and pg reads the scalar as a string.
    "ept" JSON NOT NULL CHECK (json_typeof("ept") = 'string'),
    "storageType" VARCHAR(16) NOT NULL,
    "blockHash" VARCHAR(64),
    "blockHeight" INTEGER,
    "timestamp" timestamp default CURRENT_TIMESTAMP not null
  );

CREATE INDEX IF NOT EXISTS "ModuleBlockHashIndex"
ON "Module"("blockHash");

CREATE INDEX IF NOT EXISTS "ModuleBlockHeightIndex"
ON "Module"("blockHeight");

CREATE VIEW "Utxos" AS
SELECT "rev", "address", "satoshis", "asm", "timestamp", "blockHash"
FROM "Output" WHERE "isObject" = false
  AND ("blockHash" IS NOT NULL OR "staleSince" IS NULL)
  AND NOT EXISTS
(SELECT 1 FROM "Input" ip WHERE "ip"."outputSpent" = "Output"."rev"
  AND (ip."blockHash" IS NOT NULL OR NOT EXISTS (
    SELECT 1 FROM "Output" spender
    WHERE split_part(spender.rev, ':', 1) = split_part(ip."spendingInput", ':', 1)
      AND spender."blockHash" IS NULL AND spender."staleSince" IS NOT NULL
  )))

