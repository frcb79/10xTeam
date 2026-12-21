-- ============================================================================
-- 10xteam Growth OS — Postcheck SQL de SOLO LECTURA posterior a SQL 01..08
-- Cero mutaciones | Falla explicitamente ante cualquier desvio de seguridad/esquema
-- ============================================================================
DO $$
DECLARE
  expected_tables text[] := ARRAY[
    'budget',
    'binding',
    'strategy_review',
    'hybrid_context',
    'ai_budget_policies',
    'ai_budget_reservations',
    'ai_budget_audit_events',
    'ai_enrichment_jobs',
    'preparation_priorities'
  ];
  expected_rpcs text[] := ARRAY[
    'public.growth_reserve_admission_budget(text,text,text)',
    'public.growth_bind_verified_admission(uuid,text,text,text,text,text,text,text,text,text)',
    'public.growth_resolve_admission(text)',
    'public.growth_admission_draft(text,text,integer,jsonb)',
    'public.growth_resume_verified_admission(uuid,text,text)',
    'public.growth_admission_strategy_review(text,text,integer,integer,jsonb)',
    'public.growth_admission_hybrid_context(text,text,integer,integer,jsonb)',
    'public.growth_ai_resolve_business_scope(text)',
    'public.growth_ai_budget_reserve(text,text,text,text,text,text,text,text,bigint)',
    'public.growth_ai_budget_settle(text,text,bigint,integer,integer)',
    'public.growth_ai_budget_finalize(text,text,boolean,text)',
    'public.growth_ai_budget_mark_risk(text,text,text,boolean)',
    'public.growth_ai_budget_reconcile(text,text,bigint,text)',
    'public.growth_ai_enrichment_claim(text,text,integer,integer,text,text,text,integer)',
    'public.growth_ai_enrichment_complete(text,text,text,integer,integer,text,jsonb,text,text,boolean)',
    'public.growth_ai_enrichment_status(text,integer,integer,text)',
    'public.growth_ai_enrichment_cancel(text,text)',
    'public.growth_admission_preparation_priorities(text,text,integer,integer,integer,jsonb)'
  ];
  t text;
  f text;
  r text;
  v_rls boolean;
  v_secdef boolean;
  v_cfg text[];
  v_comm_enabled boolean;
  v_halted boolean;
BEGIN
  FOR r IN SELECT unnest(ARRAY['public', 'anon', 'authenticated']) LOOP
    IF has_schema_privilege(r, 'growth_admission_private', 'USAGE') THEN
      RAISE EXCEPTION 'POSTCHECK FAIL: schema growth_admission_private exposed to %', r;
    END IF;
  END LOOP;
  IF NOT has_schema_privilege('service_role', 'growth_admission_private', 'USAGE') THEN
    RAISE EXCEPTION 'POSTCHECK FAIL: service_role missing USAGE on growth_admission_private';
  END IF;

  FOREACH t IN ARRAY expected_tables LOOP
    SELECT c.relrowsecurity INTO v_rls
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'growth_admission_private' AND c.relname = t AND c.relkind = 'r';
    IF v_rls IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'POSTCHECK FAIL: table growth_admission_private.% missing or RLS disabled', t;
    END IF;
    FOR r IN SELECT unnest(ARRAY['public', 'anon', 'authenticated']) LOOP
      IF has_table_privilege(r, 'growth_admission_private.' || t, 'SELECT')
         OR has_table_privilege(r, 'growth_admission_private.' || t, 'INSERT')
         OR has_table_privilege(r, 'growth_admission_private.' || t, 'UPDATE')
         OR has_table_privilege(r, 'growth_admission_private.' || t, 'DELETE') THEN
        RAISE EXCEPTION 'POSTCHECK FAIL: table growth_admission_private.% exposed to %', t, r;
      END IF;
    END LOOP;
  END LOOP;

  FOREACH t IN ARRAY ARRAY['binding','strategy_review','hybrid_context','ai_budget_policies','ai_budget_reservations','ai_enrichment_jobs','preparation_priorities'] LOOP
    IF has_table_privilege('service_role', 'growth_admission_private.' || t, 'DELETE')
       OR has_table_privilege('service_role', 'growth_admission_private.' || t, 'TRUNCATE') THEN
      RAISE EXCEPTION 'POSTCHECK FAIL: unexpected DELETE/TRUNCATE for service_role on %', t;
    END IF;
  END LOOP;
  IF has_table_privilege('service_role', 'growth_admission_private.ai_budget_audit_events', 'UPDATE')
     OR has_table_privilege('service_role', 'growth_admission_private.ai_budget_audit_events', 'DELETE') THEN
    RAISE EXCEPTION 'POSTCHECK FAIL: ai_budget_audit_events must be append-only for service_role';
  END IF;

  FOREACH f IN ARRAY expected_rpcs LOOP
    IF to_regprocedure(f) IS NULL THEN
      RAISE EXCEPTION 'POSTCHECK FAIL: missing RPC %', f;
    END IF;
    SELECT prosecdef, proconfig INTO v_secdef, v_cfg FROM pg_proc WHERE oid = to_regprocedure(f);
    IF v_secdef IS TRUE THEN
      RAISE EXCEPTION 'POSTCHECK FAIL: RPC % is unexpectedly SECURITY DEFINER', f;
    END IF;
    IF v_cfg IS NULL OR NOT ('search_path=' = ANY(v_cfg) OR 'search_path=""' = ANY(v_cfg)) THEN
      RAISE EXCEPTION 'POSTCHECK FAIL: RPC % missing empty search_path (proconfig=%)', f, v_cfg;
    END IF;
    FOR r IN SELECT unnest(ARRAY['public', 'anon', 'authenticated']) LOOP
      IF has_function_privilege(r, to_regprocedure(f), 'EXECUTE') THEN
        RAISE EXCEPTION 'POSTCHECK FAIL: RPC % exposed to %', f, r;
      END IF;
    END LOOP;
    IF NOT has_function_privilege('service_role', to_regprocedure(f), 'EXECUTE') THEN
      RAISE EXCEPTION 'POSTCHECK FAIL: service_role missing EXECUTE on %', f;
    END IF;
  END LOOP;

  SELECT commercial_execution_enabled, halted INTO v_comm_enabled, v_halted
  FROM growth_admission_private.ai_budget_policies
  WHERE policy_key = 'default_commercial';
  IF v_comm_enabled IS DISTINCT FROM false OR v_halted IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'POSTCHECK FAIL: default_commercial mismatch (enabled=%, halted=%)', v_comm_enabled, v_halted;
  END IF;

  RAISE NOTICE 'PASS 02-postcheck-read-only: 9 private tables RLS, 18 RPCs SECURITY INVOKER + search_path="", least-privilege service_role, and default_commercial=OFF verified.';
END $$;
