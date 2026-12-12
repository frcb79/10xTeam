-- DESTRUCTIVE ROLLBACK FOR 05-hybrid-context.candidate.sql (DISPOSABLE DATA ONLY).
-- WARNING: Dropping growth_admission_private.hybrid_context PERMANENTLY DELETES persisted hybrid confirmations
-- and optional answers. This rollback is NOT a lossless restore and must ONLY be rehearsed on disposable synthetic data.
-- Existing admission tables (binding, budget, strategy_review, onboarding_sessions, contact_leads, onboarding_events)
-- remain untouched; prior audit rows in public.onboarding_events are preserved for append-only traceability.

BEGIN;

DROP FUNCTION IF EXISTS public.growth_admission_hybrid_context(text, text, integer, integer, jsonb);
DROP TABLE IF EXISTS growth_admission_private.hybrid_context;

COMMIT;
