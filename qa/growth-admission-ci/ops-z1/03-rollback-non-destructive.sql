-- ============================================================================
-- 10xteam Growth OS — Rollback NO DESTRUCTIVO (Capa 2 DB) para SQL 01..08
-- CERO DROP TABLE | CERO perdida de datos o bitacoras de auditoria
-- ============================================================================
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '15s';

UPDATE growth_admission_private.ai_budget_policies
SET commercial_execution_enabled = false,
    halted = true,
    halt_reason = 'non_destructive_operator_rollback',
    updated_at = clock_timestamp()
WHERE policy_key = 'default_commercial';

REVOKE EXECUTE ON FUNCTION public.growth_admission_preparation_priorities(text,text,integer,integer,integer,jsonb) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_ai_enrichment_cancel(text,text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_ai_enrichment_status(text,integer,integer,text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_ai_enrichment_complete(text,text,text,integer,integer,text,jsonb,text,text,boolean) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_ai_enrichment_claim(text,text,integer,integer,text,text,text,integer) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_ai_budget_reconcile(text,text,bigint,text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_ai_budget_mark_risk(text,text,text,boolean) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_ai_budget_finalize(text,text,boolean,text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_ai_budget_settle(text,text,bigint,integer,integer) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_ai_budget_reserve(text,text,text,text,text,text,text,text,bigint) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_ai_resolve_business_scope(text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_admission_hybrid_context(text,text,integer,integer,jsonb) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_admission_strategy_review(text,text,integer,integer,jsonb) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_resume_verified_admission(uuid,text,text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_admission_draft(text,text,integer,jsonb) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_resolve_admission(text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_bind_verified_admission(uuid,text,text,text,text,text,text,text,text,text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.growth_reserve_admission_budget(text,text,text) FROM service_role;

NOTIFY pgrst, 'reload schema';
