-- Destructive rollback for 08-preparation-priorities.candidate.sql ONLY.
-- Disposable QA / unpromoted S3 candidate rollback. Leaves 01..07 and all baseline tables untouched.
BEGIN;

DROP FUNCTION IF EXISTS public.growth_admission_preparation_priorities(text, text, integer, integer, integer, jsonb);
DROP TABLE IF EXISTS growth_admission_private.preparation_priorities;

COMMIT;
