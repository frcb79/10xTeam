-- Local/CI parity helper replicating live 10xteam baseline elements observed on 2026-12-18:
--   1. Migration 08 (20260827201536_01b_fix_update_updated_at_search_path)
--   2. Supabase ensure_rls event trigger (rls_auto_enable() revoked from PUBLIC/anon/authenticated/service_role)
--   3. Three synthetic historical onboarding_sessions rows (2 authenticated, 1 guest) to verify 0 collateral mutations.
-- Synthetic local/CI parity only. Never apply to hosted projects.

ALTER FUNCTION public.update_updated_at() SET search_path = public;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
RETURNS event_trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT * FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table', 'partitioned table')
  LOOP
    IF cmd.schema_name = 'public' THEN
      EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', cmd.object_identity);
    END IF;
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated, service_role;

DROP EVENT TRIGGER IF EXISTS ensure_rls;
CREATE EVENT TRIGGER ensure_rls
  ON ddl_command_end
  WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  EXECUTE FUNCTION public.rls_auto_enable();

INSERT INTO auth.users(id)
VALUES
  ('00000000-0000-4000-8000-000000000901'),
  ('00000000-0000-4000-8000-000000000902')
ON CONFLICT DO NOTHING;

INSERT INTO public.onboarding_sessions (id, owner_user_id, guest_hash, draft, plan)
VALUES
  ('10000000-0000-4000-8000-000000000901', '00000000-0000-4000-8000-000000000901', NULL, '{"historical":"pilot_auth_1"}'::jsonb, '{"version":"hist-1"}'::jsonb),
  ('10000000-0000-4000-8000-000000000902', '00000000-0000-4000-8000-000000000902', NULL, '{"historical":"pilot_auth_2"}'::jsonb, '{"version":"hist-2"}'::jsonb),
  ('10000000-0000-4000-8000-000000000903', NULL, repeat('9', 64), '{"historical":"pilot_guest_3"}'::jsonb, NULL)
ON CONFLICT DO NOTHING;
