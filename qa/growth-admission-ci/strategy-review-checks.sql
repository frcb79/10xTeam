\set ON_ERROR_STOP on
DO $$ BEGIN
 IF has_function_privilege('anon','public.growth_admission_strategy_review(text,text,integer,integer,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.growth_admission_strategy_review(text,text,integer,integer,jsonb)','EXECUTE') OR has_table_privilege('authenticated','growth_admission_private.strategy_review','SELECT') THEN RAISE EXCEPTION 'review exposed'; END IF;
END $$;
SET ROLE service_role;
DO $$ DECLARE r jsonb; payload jsonb; review jsonb; BEGIN
 r:=public.growth_admission_strategy_review(repeat('4',64),'recover',1,NULL,NULL);
 IF r->>'status' IS DISTINCT FROM 'conflict' THEN RAISE EXCEPTION 'incomplete review accepted %',r; END IF;
 payload:='{"currentStep":6,"completedSteps":[1,2,3,4,5,6],"websiteUrl":null,"answers":{"step2":null,"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":{"ownerEmail":"qa-b@example.invalid"}},"commercial":{"lang":"es","requestedPlan":"scale","intent":"scale","consent":true}}';
 r:=public.growth_admission_draft(repeat('4',64),'save_progress',1,payload);
 IF r->>'version' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'fixture draft %',r; END IF;
 review:=jsonb_build_object('digest',repeat('a',64),'context','{"goal":"sales"}'::jsonb,'direction','Synthetic direction');
 r:=public.growth_admission_strategy_review(repeat('4',64),'review',2,0,review);
 IF r->>'revision' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'review save %',r; END IF;
 r:=public.growth_admission_strategy_review(repeat('4',64),'review',2,0,review);
 IF r->>'revision' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'idempotent retry %',r; END IF;
 r:=public.growth_admission_strategy_review(repeat('4',64),'review',2,0,jsonb_set(review,'{digest}',to_jsonb(repeat('b',64))));
 IF r->>'status' IS DISTINCT FROM 'conflict' THEN RAISE EXCEPTION 'stale revision %',r; END IF;
 r:=public.growth_admission_strategy_review(repeat('4',64),'recover',2,NULL,NULL);
 IF r->>'digest' IS DISTINCT FROM repeat('a',64) OR r->>'direction' IS DISTINCT FROM 'Synthetic direction' OR r->>'revision' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'restore %',r; END IF;
 IF (SELECT count(*) FROM public.onboarding_events WHERE event_type='commercial_strategy_reviewed')<>1 THEN RAISE EXCEPTION 'duplicate event'; END IF;
 r:=public.growth_admission_draft(repeat('4',64),'save_progress',2,payload);
 IF r->>'version' IS DISTINCT FROM '3' THEN RAISE EXCEPTION 'reopen %',r; END IF;
 r:=public.growth_admission_strategy_review(repeat('4',64),'review',2,1,review);
 IF r->>'status' IS DISTINCT FROM 'conflict' THEN RAISE EXCEPTION 'stale source %',r; END IF;
 r:=public.growth_admission_strategy_review(repeat('4',64),'recover',3,NULL,NULL);
 IF r->>'found' IS DISTINCT FROM 'false' OR r->>'revision' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'stale recovery %',r; END IF;
 IF (SELECT count(*) FROM public.onboarding_sessions WHERE plan IS NOT NULL OR commercial_trial_started_at IS NOT NULL)<>0 OR (SELECT count(*) FROM public.onboarding_form_outbox)<>0 THEN RAISE EXCEPTION 'execution side effects'; END IF;
 RAISE NOTICE 'PASS review CAS, retry, restore, source invalidation and no execution';
END $$;
RESET ROLE;
