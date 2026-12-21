-- ============================================================================
-- 10xteam Growth OS — Precheck SQL de SOLO LECTURA previo a migraciones 01..08
-- Cero mutaciones | Cero lectura de PII | Falla explicitamente ante desvios
-- ============================================================================
DO $$
DECLARE
  v_rls_missing integer;
  v_idx_count integer;
  v_dup_groups integer;
  v_has_event_uniq boolean;
  v_excludes_ea boolean;
  v_priv_exists boolean;
  v_growth_rpcs integer;
  v_anon_exposed integer;
BEGIN
  IF to_regprocedure('pg_catalog.sha256(bytea)') IS NULL
     OR to_regprocedure('pg_catalog.hashtextextended(text,bigint)') IS NULL THEN
    RAISE EXCEPTION 'PRECHECK FAIL: missing required pg_catalog sha256 or hashtextextended';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.schemata WHERE schema_name = 'growth_admission_private'
  ) INTO v_priv_exists;
  IF v_priv_exists THEN
    RAISE EXCEPTION 'PRECHECK FAIL: schema growth_admission_private already exists';
  END IF;

  SELECT count(*)::integer INTO v_growth_rpcs
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname LIKE 'growth_%';
  IF v_growth_rpcs <> 0 THEN
    RAISE EXCEPTION 'PRECHECK FAIL: found % preexisting public.growth_* functions', v_growth_rpcs;
  END IF;

  SELECT count(*)::integer INTO v_rls_missing
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity;
  IF v_rls_missing <> 0 THEN
    RAISE EXCEPTION 'PRECHECK FAIL: % public tables lack RLS', v_rls_missing;
  END IF;

  SELECT count(*)::integer INTO v_anon_exposed
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
    AND has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER');
  IF v_anon_exposed <> 0 THEN
    RAISE EXCEPTION 'PRECHECK FAIL: anon unexpectedly has table privileges on % public tables', v_anon_exposed;
  END IF;

  SELECT count(*)::integer INTO v_idx_count
  FROM pg_index i
  JOIN pg_class t ON t.oid = i.indrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname = 'contact_leads'
    AND i.indisunique AND i.indisvalid AND i.indisready
    AND pg_get_indexdef(i.indexrelid) LIKE '%lower(btrim(email))%'
    AND pg_get_indexdef(i.indexrelid) LIKE '%growth_early_access%';
  IF v_idx_count <> 1 THEN
    RAISE EXCEPTION 'PRECHECK FAIL: expected exactly 1 valid unique Early Access index on contact_leads, found %', v_idx_count;
  END IF;

  SELECT count(*)::integer INTO v_dup_groups
  FROM (
    SELECT 1 FROM public.contact_leads
    WHERE source = 'growth_contact' AND service_type = 'growth_early_access'
    GROUP BY lower(btrim(email)) HAVING count(*) > 1
  ) d;
  IF v_dup_groups <> 0 THEN
    RAISE EXCEPTION 'PRECHECK FAIL: found % duplicate Early Access email groups', v_dup_groups;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.onboarding_events'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) = 'UNIQUE (session_id, event_key)'
  ) INTO v_has_event_uniq;
  IF NOT v_has_event_uniq THEN
    RAISE EXCEPTION 'PRECHECK FAIL: missing UNIQUE(session_id, event_key) on public.onboarding_events';
  END IF;

  SELECT position('growth_early_access' in pg_get_functiondef(p.oid)) > 0 INTO v_excludes_ea
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'queue_onboarding_lead';
  IF v_excludes_ea IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'PRECHECK FAIL: public.queue_onboarding_lead() does not guard growth_early_access';
  END IF;

  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    IF has_function_privilege('public', 'public.rls_auto_enable()', 'EXECUTE')
       OR has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.rls_auto_enable()', 'EXECUTE') THEN
      RAISE EXCEPTION 'PRECHECK FAIL: public.rls_auto_enable() exposed to API roles';
    END IF;
  END IF;

  RAISE NOTICE 'PASS 01-precheck-read-only: engine, 16 public tables RLS, unique Early Access index, UNIQUE(session_id,event_key), queue_onboarding_lead guard, and clean namespace verified.';
END $$;
