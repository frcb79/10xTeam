-- Clean rollback for 07-ai-enrichment-jobs.candidate.sql (disposable QA DB only).
-- Never touches 01..06 tables, onboarding_sessions, or contact_leads.
BEGIN;
DROP FUNCTION IF EXISTS public.growth_ai_enrichment_cancel(text, text);
DROP FUNCTION IF EXISTS public.growth_ai_enrichment_status(text, integer, integer, text);
DROP FUNCTION IF EXISTS public.growth_ai_enrichment_complete(text, text, text, integer, integer, text, jsonb, text, text, boolean);
DROP FUNCTION IF EXISTS public.growth_ai_enrichment_complete(text, text, text, integer, integer, text, jsonb, text);
DROP FUNCTION IF EXISTS public.growth_ai_enrichment_claim(text, text, integer, integer, text, text, text, integer);
DROP TABLE IF EXISTS growth_admission_private.ai_enrichment_jobs;
COMMIT;
