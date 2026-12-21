-- Versioned Supabase migration promoted from qa/growth-admission-ci/02-persistence.candidate.sql (AUT-Z1).
-- Additive DDL only (growth_admission_private + service_role-only public.growth_* RPCs).
-- Commercial AI execution remains STRICTLY OFF by default (triple-lock).
-- Compatible with Supabase CLI/MCP transaction wrapping and psql -1.
SET LOCAL lock_timeout = '5s';
CREATE TABLE growth_admission_private.binding (
 auth_user_id uuid PRIMARY KEY REFERENCES auth.users(id),
 email text NOT NULL UNIQUE CHECK(email=lower(btrim(email)) AND length(email) BETWEEN 3 AND 200),
 lead_id uuid NOT NULL UNIQUE REFERENCES public.contact_leads(id),
 draft_hash text NOT NULL UNIQUE CHECK(draft_hash ~ '^[0-9a-f]{64}$'),
 draft_id uuid UNIQUE REFERENCES public.onboarding_sessions(id),
 session_hash text NOT NULL UNIQUE CHECK(session_hash ~ '^[0-9a-f]{64}$'),
 verified_at timestamptz NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz,
 plan text NOT NULL CHECK(plan IN ('growth','scale','')),
 intent text NOT NULL CHECK(intent IN ('growth','scale','multi','solo','neutral')),
 consent_version text NOT NULL CHECK(length(consent_version) BETWEEN 1 AND 100),
 registration_name text NOT NULL CHECK(length(btrim(registration_name)) BETWEEN 2 AND 160),
 registration_company text NOT NULL CHECK(length(btrim(registration_company)) BETWEEN 2 AND 200),
 registration_phone text NOT NULL CHECK(length(registration_phone)<=40)
);
ALTER TABLE growth_admission_private.binding ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON growth_admission_private.binding FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON growth_admission_private.binding TO service_role;
CREATE FUNCTION public.growth_bind_verified_admission(p_user uuid,p_email text,p_name text,p_phone text,p_plan text,p_intent text,p_consent_version text,p_session_hash text,p_draft_hash text,p_company text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b growth_admission_private.binding%ROWTYPE; v_lead uuid; v_now timestamptz:=clock_timestamp();
BEGIN
 IF p_user IS NULL OR p_email IS NULL OR p_email<>lower(btrim(p_email)) OR length(p_email)>200
 OR p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
 OR p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 160
 OR (p_phone IS NOT NULL AND length(p_phone)>40)
 OR p_company IS NULL OR length(btrim(p_company)) NOT BETWEEN 2 AND 200
 OR p_name ~ '[[:cntrl:]]' OR p_company ~ '[[:cntrl:]]' OR coalesce(p_phone,'') ~ '[[:cntrl:]]'
 OR p_plan IS NULL OR p_plan NOT IN ('growth','scale','')
 OR p_intent IS NULL OR p_intent NOT IN ('growth','scale','multi','solo','neutral')
 OR p_consent_version IS NULL OR length(p_consent_version) NOT BETWEEN 1 AND 100
 OR p_session_hash IS NULL OR p_session_hash !~ '^[0-9a-f]{64}$'
 OR p_draft_hash IS NULL OR p_draft_hash !~ '^[0-9a-f]{64}$' OR p_session_hash=p_draft_hash
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='invalid_admission'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('growth-admission-v2:'||p_email,0));
 SELECT * INTO b FROM growth_admission_private.binding WHERE auth_user_id=p_user FOR UPDATE;
 IF FOUND THEN
 IF b.email<>p_email OR b.session_hash=p_session_hash OR b.draft_hash=p_session_hash
 OR b.plan<>p_plan OR b.intent<>p_intent OR b.consent_version<>p_consent_version
 THEN RAISE EXCEPTION USING ERRCODE='P7102',MESSAGE='admission_conflict'; END IF;
 UPDATE growth_admission_private.binding SET session_hash=p_session_hash,verified_at=v_now,expires_at=v_now+interval '8 hours',revoked_at=NULL WHERE auth_user_id=p_user;
 RETURN jsonb_build_object('admitted',true,'existing',true);
 END IF;
 IF EXISTS(SELECT 1 FROM growth_admission_private.binding WHERE email=p_email) THEN RAISE EXCEPTION USING ERRCODE='P7102',MESSAGE='admission_conflict'; END IF;
 INSERT INTO public.contact_leads(name,email,phone,source,service_type)
 VALUES(btrim(p_name),p_email,p_phone,'growth_contact','growth_early_access')
 ON CONFLICT(lower(btrim(email))) WHERE source='growth_contact' AND service_type='growth_early_access' DO NOTHING RETURNING id INTO v_lead;
 IF v_lead IS NULL THEN
 SELECT id INTO v_lead FROM public.contact_leads WHERE source='growth_contact' AND service_type='growth_early_access' AND lower(btrim(email))=p_email;
 END IF;
 IF v_lead IS NULL THEN RAISE EXCEPTION USING ERRCODE='P7102',MESSAGE='admission_conflict'; END IF;
 INSERT INTO growth_admission_private.binding(auth_user_id,email,lead_id,draft_hash,session_hash,verified_at,expires_at,plan,intent,consent_version,registration_name,registration_company,registration_phone)
 VALUES(p_user,p_email,v_lead,p_draft_hash,p_session_hash,v_now,v_now+interval '8 hours',p_plan,p_intent,p_consent_version,btrim(p_name),btrim(p_company),btrim(coalesce(p_phone,'')));
 RETURN jsonb_build_object('admitted',true,'existing',false);
END $$;
CREATE FUNCTION public.growth_resolve_admission(p_session_hash text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object('leadId',lead_id,'email',email,'plan',plan,'intent',intent)
 FROM growth_admission_private.binding WHERE session_hash=p_session_hash AND revoked_at IS NULL AND expires_at>clock_timestamp();
$$;
CREATE FUNCTION public.growth_admission_draft(p_session_hash text,p_action text,p_expected_version integer,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b growth_admission_private.binding%ROWTYPE; d public.onboarding_sessions%ROWTYPE;
 v_draft jsonb; v_id uuid; v_version integer; v_completed jsonb; v_step integer; v_count integer; v_website jsonb;
BEGIN
 IF p_session_hash IS NULL OR p_session_hash !~ '^[0-9a-f]{64}$' OR p_action IS NULL OR p_action NOT IN ('save','recover','revoke','save_progress','recover_progress')
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='invalid_draft_request'; END IF;
 SELECT * INTO b FROM growth_admission_private.binding WHERE session_hash=p_session_hash FOR UPDATE;
 IF NOT FOUND OR b.revoked_at IS NOT NULL OR b.expires_at<=clock_timestamp() THEN RETURN jsonb_build_object('status','unauthorized'); END IF;
 IF p_action='revoke' THEN
 UPDATE growth_admission_private.binding SET revoked_at=clock_timestamp() WHERE auth_user_id=b.auth_user_id;
 RETURN jsonb_build_object('status','revoked'); END IF;
 IF b.draft_id IS NOT NULL THEN
 SELECT * INTO d FROM public.onboarding_sessions WHERE id=b.draft_id FOR UPDATE;
 IF NOT FOUND OR d.guest_hash IS DISTINCT FROM b.draft_hash OR d.owner_user_id IS NOT NULL
 OR d.draft#>>'{commercial,source}' IS DISTINCT FROM 'growth_early_access_v2'
 OR d.draft#>>'{commercial,leadId}' IS DISTINCT FROM b.lead_id::text
 OR d.draft#>>'{commercial,emailVerified}' IS DISTINCT FROM 'true'
 OR d.plan IS NOT NULL OR d.diagnostic IS NOT NULL OR d.provision IS DISTINCT FROM '{"status":"not_started"}'::jsonb
 OR d.functional_ready_at IS NOT NULL OR d.commercial_trial_started_at IS NOT NULL OR d.commercial_trial_ends_at IS NOT NULL OR d.evidence IS DISTINCT FROM '[]'::jsonb
 THEN RETURN jsonb_build_object('status','conflict'); END IF; END IF;
 IF p_action='recover_progress' THEN
 IF b.draft_id IS NULL THEN RETURN jsonb_build_object('status','ok','found',false,'version',0,'plan',b.plan,'intent',b.intent,'emailVerified',true,'registration',jsonb_build_object('name',b.registration_name,'company',b.registration_company,'phone',b.registration_phone)); END IF;
 RETURN jsonb_build_object('status','ok','found',true,'version',d.version,'answers',d.draft->'answers','lang',d.draft#>>'{commercial,lang}','plan',b.plan,'intent',b.intent,'emailVerified',true,'registration',jsonb_build_object('name',b.registration_name,'company',b.registration_company,'phone',b.registration_phone),'currentStep',coalesce(d.draft->'currentStep','6'::jsonb),'completedSteps',coalesce(d.draft->'completedSteps','[1,2,3,4,5,6]'::jsonb),'websiteUrl',coalesce(d.draft->'websiteUrl','null'::jsonb));
 END IF;
 IF p_action='recover' THEN
 IF b.draft_id IS NULL THEN RETURN jsonb_build_object('status','ok','found',false,'version',0); END IF;
 IF d.draft ? 'completedSteps' AND d.draft->'completedSteps' IS DISTINCT FROM '[1,2,3,4,5,6]'::jsonb THEN RETURN jsonb_build_object('status','conflict'); END IF;
 RETURN jsonb_build_object('status','ok','found',true,'version',d.version,'answers',d.draft->'answers','lang',d.draft#>>'{commercial,lang}','plan',b.plan,'intent',b.intent,'emailVerified',true);
 END IF;
 IF p_expected_version IS NULL OR p_expected_version<0 OR p_expected_version>=2147483647
 OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR octet_length(p_payload::text)>64000
 OR jsonb_typeof(p_payload->'answers') IS DISTINCT FROM 'object'
 OR (p_action='save' AND p_payload#>>'{answers,step6,ownerEmail}' IS DISTINCT FROM b.email)
 OR coalesce(p_payload#>>'{commercial,lang}','') NOT IN ('es','en')
 OR p_payload#>>'{commercial,requestedPlan}' IS DISTINCT FROM b.plan OR p_payload#>>'{commercial,intent}' IS DISTINCT FROM b.intent OR p_payload#>>'{commercial,consent}' IS DISTINCT FROM 'true'
 THEN RETURN jsonb_build_object('status','invalid'); END IF;
 IF p_action='save_progress' THEN
 IF jsonb_typeof(p_payload->'completedSteps') IS DISTINCT FROM 'array' OR jsonb_typeof(p_payload->'currentStep') IS DISTINCT FROM 'number'
 OR coalesce(p_payload->>'currentStep','') !~ '^[1-6]$' OR coalesce(jsonb_typeof(p_payload->'websiteUrl'),'missing') NOT IN ('null','string')
 OR length(coalesce(p_payload->>'websiteUrl',''))>2048 OR NOT ((p_payload->'answers') ?& ARRAY['step2','step3_b2b','step3_b2c','step4','step5','step6'])
 THEN RETURN jsonb_build_object('status','invalid'); END IF;
 v_completed:=p_payload->'completedSteps'; v_count:=jsonb_array_length(v_completed); v_step:=(p_payload->>'currentStep')::integer; v_website:=p_payload->'websiteUrl';
 IF v_count>6 OR v_step>least(6,v_count+1)
 OR v_completed IS DISTINCT FROM (SELECT coalesce(jsonb_agg(i ORDER BY i),'[]'::jsonb) FROM generate_series(1,v_count) AS g(i))
 OR (v_count=6 AND (jsonb_typeof(p_payload#>'{answers,step6}') IS DISTINCT FROM 'object' OR p_payload#>>'{answers,step6,ownerEmail}' IS DISTINCT FROM b.email))
 OR (v_count<6 AND p_payload#>'{answers,step6}' IS DISTINCT FROM 'null'::jsonb)
 THEN RETURN jsonb_build_object('status','invalid'); END IF;
 ELSE v_completed:='[1,2,3,4,5,6]'::jsonb; v_step:=6; v_website:='null'::jsonb; END IF;
 IF (b.draft_id IS NULL AND p_expected_version<>0) OR (b.draft_id IS NOT NULL AND p_expected_version<>d.version) THEN RETURN jsonb_build_object('status','conflict'); END IF;
 v_draft:=jsonb_build_object('currentStep',v_step,'completedSteps',v_completed,'websiteUrl',v_website,'answers',p_payload->'answers','commercial',jsonb_build_object('source','growth_early_access_v2','leadId',b.lead_id,'emailVerified',true,'lang',p_payload#>>'{commercial,lang}','requestedPlan',b.plan,'intent',b.intent,'consent',true,'consentVersion',b.consent_version));
 IF b.draft_id IS NULL THEN
 INSERT INTO public.onboarding_sessions(guest_hash,draft) VALUES(b.draft_hash,v_draft) RETURNING id,version INTO v_id,v_version;
 UPDATE growth_admission_private.binding SET draft_id=v_id WHERE auth_user_id=b.auth_user_id;
 ELSE
 UPDATE public.onboarding_sessions SET draft=v_draft,version=version+1,updated_at=clock_timestamp() WHERE id=b.draft_id AND version=p_expected_version RETURNING id,version INTO v_id,v_version;
 IF v_id IS NULL THEN RETURN jsonb_build_object('status','conflict'); END IF; END IF;
 INSERT INTO public.onboarding_events(session_id,event_key,event_type,actor_id,details) VALUES(v_id,'growth_admission_v2_save_'||v_version,'commercial_draft_saved','commercial:'||b.auth_user_id::text,jsonb_build_object('version',v_version));
 RETURN jsonb_build_object('status','ok','saved',true,'version',v_version);
END $$;
REVOKE ALL ON FUNCTION public.growth_bind_verified_admission(uuid,text,text,text,text,text,text,text,text,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.growth_resolve_admission(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.growth_admission_draft(text,text,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.growth_bind_verified_admission(uuid,text,text,text,text,text,text,text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_resolve_admission(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_admission_draft(text,text,integer,jsonb) TO service_role;
