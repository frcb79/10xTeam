-- DESTRUCTIVE ROLLBACK FOR 06-ai-budget-ledger.candidate.sql (DISPOSABLE DATA ONLY).
-- WARNING: Dropping AI budget tables permanently deletes reservation, settlement, and reconciliation records.
-- Must ONLY be rehearsed on disposable synthetic QA databases.

BEGIN;

DROP FUNCTION IF EXISTS public.growth_ai_budget_reconcile(text, text, bigint, text);
DROP FUNCTION IF EXISTS public.growth_ai_budget_mark_risk(text, text, text, boolean);
DROP FUNCTION IF EXISTS public.growth_ai_budget_finalize(text, text, boolean, text);
DROP FUNCTION IF EXISTS public.growth_ai_budget_settle(text, text, bigint, integer, integer);
DROP FUNCTION IF EXISTS public.growth_ai_budget_reserve(text, text, text, text, text, text, text, text, bigint);
DROP FUNCTION IF EXISTS public.growth_ai_resolve_business_scope(text);

DROP TABLE IF EXISTS growth_admission_private.ai_budget_audit_events;
DROP TABLE IF EXISTS growth_admission_private.ai_budget_reservations;
DROP TABLE IF EXISTS growth_admission_private.ai_budget_policies;

COMMIT;
