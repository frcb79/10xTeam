-- ============================================================================
-- 10xteam Growth OS — Recuperacion simetrica tras Rollback NO DESTRUCTIVO (Capa 2)
-- Re-habilita EXECUTE de service_role en las 18 RPCs manteniendo SIEMPRE
-- commercial_execution_enabled = false (triple cerrojo IA comercial OFF).
-- ============================================================================
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '15s';

GRANT EXECUTE ON FUNCTION public.growth_reserve_admission_budget(text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_bind_verified_admission(uuid,text,text,text,text,text,text,text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_resolve_admission(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_admission_draft(text,text,integer,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_resume_verified_admission(uuid,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_admission_strategy_review(text,text,integer,integer,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_admission_hybrid_context(text,text,integer,integer,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_resolve_business_scope(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_budget_reserve(text,text,text,text,text,text,text,text,bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_budget_settle(text,text,bigint,integer,integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_budget_finalize(text,text,boolean,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_budget_mark_risk(text,text,text,boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_budget_reconcile(text,text,bigint,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_enrichment_claim(text,text,integer,integer,text,text,text,integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_enrichment_complete(text,text,text,integer,integer,text,jsonb,text,text,boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_enrichment_status(text,integer,integer,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_enrichment_cancel(text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_admission_preparation_priorities(text,text,integer,integer,integer,jsonb) TO service_role;

UPDATE growth_admission_private.ai_budget_policies
SET commercial_execution_enabled = false,
    halted = false,
    halt_reason = NULL,
    updated_at = clock_timestamp()
WHERE policy_key = 'default_commercial';

NOTIFY pgrst, 'reload schema';
