-- Versioned Supabase migration promoted from qa/growth-admission-ci/03-resume.candidate.sql (AUT-Z1).
-- Additive DDL only (growth_admission_private + service_role-only public.growth_* RPCs).
-- Commercial AI execution remains STRICTLY OFF by default (triple-lock).
-- Compatible with Supabase CLI/MCP transaction wrapping and psql -1.
SET LOCAL lock_timeout = '5s';
CREATE FUNCTION public.growth_resume_verified_admission(p_user uuid,p_email text,p_session_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b growth_admission_private.binding%ROWTYPE; v_now timestamptz;
BEGIN
 IF p_user IS NULL OR p_email IS NULL OR p_email<>lower(btrim(p_email)) OR length(p_email)>200 OR p_session_hash IS NULL OR p_session_hash !~ '^[0-9a-f]{64}$' THEN
 RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='invalid_admission'; END IF;
 SELECT * INTO b FROM growth_admission_private.binding WHERE auth_user_id=p_user FOR UPDATE;
 IF NOT FOUND OR b.email<>p_email OR b.session_hash=p_session_hash OR b.draft_hash=p_session_hash THEN RETURN jsonb_build_object('admitted',false); END IF;
 v_now:=clock_timestamp();
 UPDATE growth_admission_private.binding SET session_hash=p_session_hash,verified_at=v_now,expires_at=v_now+interval '8 hours',revoked_at=NULL WHERE auth_user_id=p_user;
 RETURN jsonb_build_object('admitted',true,'existing',true);
END $$;
REVOKE ALL ON FUNCTION public.growth_resume_verified_admission(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.growth_resume_verified_admission(uuid,text,text) TO service_role;
