-- Existing PostgreSQL 15 indexes created with the split API/writer schema.
-- Apply with psql -X -v ON_ERROR_STOP=1 in a maintenance window.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, public, pg_temp;

-- Older installations require a fresh index. Never mark them as upgraded.
DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ('Output', 'rev', 'text'),
      ('Output', 'staleSince', 'timestamp'),
      ('Input', 'outputSpent', 'text'),
      ('TxStatus', 'generation', 'uuid'),
      ('BlockStatus', 'source', 'text'),
      ('Module', 'ept', 'json')
    ) AS required(tbl, col, typ)
    WHERE NOT EXISTS (
      SELECT 1 FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      WHERE c.relnamespace = 'public'::regnamespace AND c.relname = required.tbl
        AND c.relkind = 'r' AND a.attname = required.col AND NOT a.attisdropped
        AND a.atttypid = required.typ::regtype
    )
  ) THEN
    RAISE EXCEPTION 'Incompatible node schema. Check the fresh index requirement.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class
    WHERE oid = to_regclass('public."Utxos"') AND relkind = 'v' AND reloptions IS NULL
  ) THEN
    RAISE EXCEPTION 'Expected the standard public."Utxos" view';
  END IF;
END;
$preflight$;

LOCK TABLE public."Utxos" IN ACCESS EXCLUSIVE MODE;

-- Compare definitions deparsed by this server, independent of source formatting.
CREATE TEMP VIEW bcn_previous_utxos AS
SELECT "rev", "address", "satoshis", "asm", "timestamp", "blockHash"
FROM public."Output" WHERE "isObject" = false AND NOT EXISTS
(SELECT 1 FROM public."Input" ip WHERE "ip"."outputSpent" = "Output"."rev");

CREATE TEMP VIEW bcn_grace_utxos AS
SELECT "rev", "address", "satoshis", "asm", "timestamp", "blockHash"
FROM public."Output" WHERE "isObject" = false AND NOT EXISTS
(SELECT 1 FROM public."Input" ip WHERE "ip"."outputSpent" = "Output"."rev"
  AND (ip."blockHash" IS NOT NULL OR NOT EXISTS (
    SELECT 1 FROM public."Output" spender
    WHERE split_part(spender.rev, ':', 1) = split_part(ip."spendingInput", ':', 1)
      AND spender."blockHash" IS NULL AND spender."staleSince" IS NOT NULL
  )));

CREATE TEMP VIEW bcn_live_utxos AS
SELECT "rev", "address", "satoshis", "asm", "timestamp", "blockHash"
FROM public."Output" WHERE "isObject" = false
  AND ("blockHash" IS NOT NULL OR "staleSince" IS NULL)
  AND NOT EXISTS
(SELECT 1 FROM public."Input" ip WHERE "ip"."outputSpent" = "Output"."rev"
  AND (ip."blockHash" IS NOT NULL OR NOT EXISTS (
    SELECT 1 FROM public."Output" spender
    WHERE split_part(spender.rev, ':', 1) = split_part(ip."spendingInput", ':', 1)
      AND spender."blockHash" IS NULL AND spender."staleSince" IS NOT NULL
  )));

DO $upgrade$
DECLARE
  current_sql text := pg_get_viewdef('public."Utxos"'::regclass);
  target_sql text := pg_get_viewdef('pg_temp.bcn_live_utxos'::regclass);
BEGIN
  IF current_sql IS DISTINCT FROM target_sql THEN
    IF current_sql IS DISTINCT FROM pg_get_viewdef('pg_temp.bcn_previous_utxos'::regclass)
       AND current_sql IS DISTINCT FROM pg_get_viewdef('pg_temp.bcn_grace_utxos'::regclass) THEN
      RAISE EXCEPTION 'Unrecognized Utxos definition. Review customizations before upgrading.';
    END IF;
    -- Only the fixed temporary target above supplies SQL. Preserve view identity and grants.
    EXECUTE 'CREATE OR REPLACE VIEW public."Utxos" AS ' || target_sql;
  END IF;
END;
$upgrade$;

CREATE INDEX IF NOT EXISTS idx_input_outputSpent ON public."Input" ("outputSpent");

-- IF NOT EXISTS alone accepts an unrelated or invalid index with the same name.
DO $verify$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_index i
    JOIN pg_class c ON c.oid = i.indexrelid
    JOIN pg_am a ON a.oid = c.relam
    WHERE i.indexrelid = to_regclass('public.idx_input_outputspent')
      AND i.indrelid = 'public."Input"'::regclass
      AND i.indisvalid AND i.indisready AND NOT i.indisunique
      AND i.indpred IS NULL AND i.indexprs IS NULL AND i.indnatts = 1
      AND i.indnkeyatts = 1 AND a.amname = 'btree'
      AND pg_get_indexdef(i.indexrelid, 1, true) = '"outputSpent"'
  ) THEN
    RAISE EXCEPTION 'Unexpected idx_input_outputspent definition. Inspect the existing index.';
  END IF;
  IF pg_get_viewdef('public."Utxos"'::regclass) IS DISTINCT FROM
     pg_get_viewdef('pg_temp.bcn_live_utxos'::regclass) THEN
    RAISE EXCEPTION 'Utxos verification failed';
  END IF;
END;
$verify$;

DROP VIEW pg_temp.bcn_previous_utxos, pg_temp.bcn_grace_utxos, pg_temp.bcn_live_utxos;
COMMIT;
