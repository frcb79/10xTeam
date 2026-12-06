\set ON_ERROR_STOP on
DO $$ DECLARE f regprocedure; role_name text; BEGIN
 FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE proname IN ('growth_reserve_admission_budget','growth_bind_verified_admission','growth_resolve_admission','growth_admission_draft','growth_resume_verified_admission') LOOP
 FOR role_name IN SELECT unnest(ARRAY['anon','authenticated']) LOOP
 IF has_function_privilege(role_name,f,'EXECUTE') THEN RAISE EXCEPTION 'unexpected grant % %',role_name,f; END IF;
 END LOOP; END LOOP;
 IF has_schema_privilege('authenticated','growth_admission_private','USAGE') THEN RAISE EXCEPTION 'private schema exposed'; END IF;
 RAISE NOTICE 'PASS restricted grants';
END $$;
INSERT INTO public.contact_leads(name,email,phone,source,service_type) VALUES('Unverified old lead','qa-a@example.invalid','0000000000','growth_contact','growth_early_access');
SET ROLE service_role;
DO $$ DECLARE r jsonb; n bigint; i integer; payload jsonb; BEGIN
 FOR i IN 1..5 LOOP IF NOT public.growth_reserve_admission_budget('verify',repeat('a',64),repeat('b',64)) THEN RAISE EXCEPTION 'early budget denial'; END IF; END LOOP;
 SELECT sum(used) INTO n FROM growth_admission_private.budget;
 IF public.growth_reserve_admission_budget('verify',repeat('c',64),repeat('b',64)) OR (SELECT sum(used) FROM growth_admission_private.budget)<>n THEN RAISE EXCEPTION 'budget denied call modified counters'; END IF;
 RAISE NOTICE 'PASS atomic rate limit';
 r:=public.growth_bind_verified_admission('00000000-0000-4000-8000-000000000001','qa-a@example.invalid','Synthetic A',NULL,'growth','growth','qa-v1',repeat('d',64),repeat('e',64),'Verified A Company');
 IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind'; END IF;
 r:=public.growth_admission_draft(repeat('d',64),'recover_progress',NULL,NULL);
 IF r->>'found' IS DISTINCT FROM 'false' OR r->>'emailVerified' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'empty recovery'; END IF;
 IF r->'registration' IS DISTINCT FROM '{"name":"Synthetic A","company":"Verified A Company","phone":""}'::jsonb THEN RAISE EXCEPTION 'unverified profile contamination'; END IF;
 IF public.growth_resolve_admission(repeat('d',64)) ? 'registration' THEN RAISE EXCEPTION 'profile returned in generic resolver'; END IF;
 RAISE NOTICE 'PASS registration captured after verification, independent from preexisting lead';
 payload:='{"currentStep":2,"completedSteps":[1],"websiteUrl":null,"answers":{"step2":null,"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":null},"commercial":{"lang":"en","requestedPlan":"growth","intent":"growth","consent":true}}';
 r:=public.growth_admission_draft(repeat('d',64),'save_progress',0,payload);
 IF r->>'version' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'save %',r; END IF;
 r:=public.growth_admission_draft(repeat('d',64),'save_progress',0,payload);
 IF r->>'status' IS DISTINCT FROM 'conflict' THEN RAISE EXCEPTION 'stale save'; END IF;
 r:=public.growth_admission_draft(repeat('d',64),'save_progress',1,jsonb_set(payload,'{currentStep}','6'));
 IF r->>'status' IS DISTINCT FROM 'invalid' THEN RAISE EXCEPTION 'step skip'; END IF;
 r:=public.growth_admission_draft(repeat('d',64),'recover_progress',NULL,NULL);
 IF r->>'currentStep' IS DISTINCT FROM '2' OR r->'completedSteps' IS DISTINCT FROM '[1]'::jsonb OR r->>'lang' IS DISTINCT FROM 'en' OR r ? 'draftId' THEN RAISE EXCEPTION 'recovery'; END IF;
 r:=public.growth_admission_draft(repeat('d',64),'recover',NULL,NULL);
 IF r->>'status' IS DISTINCT FROM 'conflict' THEN RAISE EXCEPTION 'incomplete legacy recovery'; END IF;
 RAISE NOTICE 'PASS save, recovery, CAS, skipped stage and partial scope';
 BEGIN
 PERFORM public.growth_bind_verified_admission('00000000-0000-4000-8000-000000000002','qa-a@example.invalid','Synthetic B',NULL,'growth','growth','qa-v1',repeat('2',64),repeat('3',64),'Other Company');
 RAISE EXCEPTION 'cross-owner binding accepted';
 EXCEPTION WHEN SQLSTATE 'P7102' THEN NULL; END;
 r:=public.growth_resume_verified_admission('00000000-0000-4000-8000-000000000002','qa-a@example.invalid',repeat('6',64));
 IF r->>'admitted' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'cross-owner resume'; END IF;
 r:=public.growth_resume_verified_admission('00000000-0000-4000-8000-000000000001','qa-a@example.invalid',repeat('f',64));
 IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'resume'; END IF;
 r:=public.growth_admission_draft(repeat('d',64),'recover_progress',NULL,NULL);
 IF r->>'status' IS DISTINCT FROM 'unauthorized' THEN RAISE EXCEPTION 'old token'; END IF;
 r:=public.growth_admission_draft(repeat('f',64),'recover_progress',NULL,NULL);
 IF r->>'version' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'resume lost draft'; END IF;
 IF r#>>'{registration,company}' IS DISTINCT FROM 'Verified A Company' THEN RAISE EXCEPTION 'profile lost on recovery'; END IF;
 IF public.growth_admission_draft(repeat('d',64),'recover_progress',NULL,NULL) ? 'registration' THEN RAISE EXCEPTION 'old token disclosed profile'; END IF;
 RAISE NOTICE 'PASS cross-owner denial and rotation';
 PERFORM public.growth_admission_draft(repeat('f',64),'revoke',NULL,NULL);
 r:=public.growth_admission_draft(repeat('f',64),'save_progress',1,payload);
 IF r->>'status' IS DISTINCT FROM 'unauthorized' THEN RAISE EXCEPTION 'revoked write'; END IF;
 RAISE NOTICE 'PASS revoked session denied';
 r:=public.growth_bind_verified_admission('00000000-0000-4000-8000-000000000002','qa-b@example.invalid','Synthetic B',NULL,'scale','scale','qa-v1',repeat('4',64),repeat('5',64),'Verified B Company');
 IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind second'; END IF;
END $$;
RESET ROLE;
