-- Versioned Supabase migration promoted from qa/growth-admission-ci/04-strategy-review.candidate.sql (AUT-Z1).
-- Additive DDL only (growth_admission_private + service_role-only public.growth_* RPCs).
-- Commercial AI execution remains STRICTLY OFF by default (triple-lock).
-- Compatible with Supabase CLI/MCP transaction wrapping and psql -1.
SET LOCAL lock_timeout = '5s';
CREATE TABLE growth_admission_private.strategy_review (
 draft_id uuid PRIMARY KEY REFERENCES public.onboarding_sessions(id),
 source_version integer NOT NULL CHECK(source_version>0),
 revision integer NOT NULL CHECK(revision>0),
 digest text NOT NULL CHECK(digest ~ '^[0-9a-f]{64}$'),
 context jsonb NOT NULL CHECK(jsonb_typeof(context)='object' AND octet_length(context::text)<=16000),
 direction text NOT NULL CHECK(length(direction)<=1000),
 reviewed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE growth_admission_private.strategy_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON growth_admission_private.strategy_review FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON growth_admission_private.strategy_review TO service_role;

CREATE FUNCTION public.growth_admission_strategy_review(p_session_hash text,p_action text,p_source_version integer,p_expected_revision integer,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b growth_admission_private.binding%ROWTYPE; s growth_admission_private.strategy_review%ROWTYPE; current_draft jsonb; v_revision integer; result jsonb;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('recover','review') OR p_source_version IS NULL OR p_source_version<1 THEN
  RETURN jsonb_build_object('status','invalid'); END IF;
 -- Reuse all ownership, revocation, expiry and non-execution checks, under the same transaction locks.
 current_draft:=public.growth_admission_draft(p_session_hash,'recover_progress',NULL,NULL);
 IF current_draft->>'status' IS DISTINCT FROM 'ok' THEN RETURN current_draft; END IF;
 IF current_draft->>'found' IS DISTINCT FROM 'true' OR current_draft->'completedSteps' IS DISTINCT FROM '[1,2,3,4,5,6]'::jsonb
 OR current_draft->>'version' IS DISTINCT FROM p_source_version::text THEN RETURN jsonb_build_object('status','conflict'); END IF;
 SELECT * INTO b FROM growth_admission_private.binding WHERE session_hash=p_session_hash;
 IF NOT FOUND OR current_draft#>>'{answers,step6,ownerEmail}' IS DISTINCT FROM b.email THEN RETURN jsonb_build_object('status','conflict'); END IF;
 SELECT * INTO s FROM growth_admission_private.strategy_review WHERE draft_id=b.draft_id FOR UPDATE;
 v_revision:=CASE WHEN FOUND AND s.source_version=p_source_version THEN s.revision ELSE 0 END;
 IF p_action='recover' THEN
  IF v_revision=0 THEN RETURN jsonb_build_object('status','ok','found',false,'revision',0); END IF;
  RETURN jsonb_build_object('status','ok','found',true,'revision',s.revision,'digest',s.digest,'context',s.context,'direction',s.direction);
 END IF;
 IF p_expected_revision IS NULL OR p_expected_revision<0 OR p_expected_revision>=2147483646 OR p_payload IS NULL
 OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR octet_length(p_payload::text)>16000
 OR NOT (p_payload ?& ARRAY['digest','context','direction']) OR (SELECT count(*) FROM jsonb_object_keys(p_payload))<>3
 OR coalesce(p_payload->>'digest','') !~ '^[0-9a-f]{64}$' OR jsonb_typeof(p_payload->'context') IS DISTINCT FROM 'object'
 OR jsonb_typeof(p_payload->'direction') IS DISTINCT FROM 'string' OR length(p_payload->>'direction')>1000
 THEN RETURN jsonb_build_object('status','invalid'); END IF;
 -- Identical immediate retry: no duplicate event. A different stale review never overwrites.
 IF v_revision>0 AND p_expected_revision IN (v_revision,v_revision-1) AND s.digest=p_payload->>'digest'
 AND s.context=p_payload->'context' AND s.direction=p_payload->>'direction' THEN
  RETURN jsonb_build_object('status','ok','saved',true,'revision',v_revision); END IF;
 IF p_expected_revision<>v_revision THEN RETURN jsonb_build_object('status','conflict'); END IF;
 INSERT INTO growth_admission_private.strategy_review(draft_id,source_version,revision,digest,context,direction)
 VALUES(b.draft_id,p_source_version,v_revision+1,p_payload->>'digest',p_payload->'context',p_payload->>'direction')
 ON CONFLICT(draft_id) DO UPDATE SET source_version=excluded.source_version,revision=excluded.revision,digest=excluded.digest,context=excluded.context,direction=excluded.direction,reviewed_at=clock_timestamp();
 INSERT INTO public.onboarding_events(session_id,event_key,event_type,actor_id,details)
 VALUES(b.draft_id,'growth_strategy_review_'||p_source_version||'_'||(v_revision+1),'commercial_strategy_reviewed','commercial:'||b.auth_user_id::text,
 jsonb_build_object('sourceVersion',p_source_version,'revision',v_revision+1,'digest',p_payload->>'digest'));
 RETURN jsonb_build_object('status','ok','saved',true,'revision',v_revision+1);
END $$;
REVOKE ALL ON FUNCTION public.growth_admission_strategy_review(text,text,integer,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.growth_admission_strategy_review(text,text,integer,integer,jsonb) TO service_role;
