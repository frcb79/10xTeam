-- Versioned Supabase migration promoted from qa/growth-admission-ci/01-budget.candidate.sql (AUT-Z1).
-- Additive DDL only (growth_admission_private + service_role-only public.growth_* RPCs).
-- Commercial AI execution remains STRICTLY OFF by default (triple-lock).
-- Compatible with Supabase CLI/MCP transaction wrapping and psql -1.
SET LOCAL lock_timeout = '5s';
CREATE SCHEMA growth_admission_private;
REVOKE ALL ON SCHEMA growth_admission_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA growth_admission_private TO service_role;
CREATE TABLE growth_admission_private.budget (
 operation text NOT NULL, kind text NOT NULL,
 tag text NOT NULL CHECK(tag ~ '^[0-9a-f]{64}$' OR tag='global'),
 starts_at bigint NOT NULL, expires_at bigint NOT NULL CHECK(expires_at>starts_at),
 used integer NOT NULL CHECK(used>0), PRIMARY KEY(operation,kind,tag,starts_at)
);
CREATE INDEX budget_expiry_idx ON growth_admission_private.budget(expires_at);
ALTER TABLE growth_admission_private.budget ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON growth_admission_private.budget FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON growth_admission_private.budget TO service_role;
CREATE FUNCTION public.growth_reserve_admission_budget(p_operation text,p_primary text,p_secondary text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_now bigint:=floor(extract(epoch from clock_timestamp()))::bigint;
 b record; v_start bigint; v_used integer;
BEGIN
 IF p_operation IS NULL OR p_operation NOT IN ('registration','verify','save','recover')
 OR p_primary IS NULL OR p_primary !~ '^[0-9a-f]{64}$'
 OR p_secondary IS NULL OR p_secondary !~ '^[0-9a-f]{64}$' THEN
 RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='invalid_budget_input'; END IF;
 BEGIN
 FOR b IN SELECT * FROM (VALUES
 ('global','global',600,CASE p_operation WHEN 'registration' THEN 300 WHEN 'verify' THEN 600 ELSE 3000 END),
 ('primary',p_primary,600,CASE p_operation WHEN 'registration' THEN 20 ELSE 30 END),
 ('secondary',p_secondary,CASE p_operation WHEN 'registration' THEN 3600 WHEN 'verify' THEN 900 ELSE 600 END,CASE p_operation WHEN 'registration' THEN 3 WHEN 'verify' THEN 5 ELSE 15 END),
 ('resend',p_secondary,60,1)) AS v(kind,tag,seconds,maximum)
 WHERE v.kind<>'resend' OR p_operation='registration' ORDER BY v.kind,v.tag
 LOOP
 v_start:=(v_now/b.seconds)*b.seconds; v_used:=NULL;
 INSERT INTO growth_admission_private.budget AS existing(operation,kind,tag,starts_at,expires_at,used)
 VALUES(p_operation,b.kind,b.tag,v_start,v_start+b.seconds,1)
 ON CONFLICT(operation,kind,tag,starts_at) DO UPDATE SET used=existing.used+1 WHERE existing.used<b.maximum
 RETURNING used INTO v_used;
 IF v_used IS NULL THEN RAISE EXCEPTION USING ERRCODE='P7101',MESSAGE='budget_denied'; END IF;
 END LOOP;
 EXCEPTION WHEN SQLSTATE 'P7101' THEN RETURN false;
 END;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.growth_reserve_admission_budget(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.growth_reserve_admission_budget(text,text,text) TO service_role;
