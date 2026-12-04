-- APPLIED via Supabase migration growth_early_access_unique_normalized_email on 2026-12-03.
-- Table was empty; transactional CREATE UNIQUE INDEX with 3s lock timeout and 15s statement timeout.
-- Verified indisvalid, indisready, indisunique = true; RLS and existing grants unchanged.
-- Apply only with specific production approval after the preflight returns duplicate_groups = 0 and excess_rows = 0.
-- Scope: Early Access; does not touch DEV or any other service.
-- Preflight (read only; no personal emails returned):
select count(*) as duplicate_groups, coalesce(sum(n - 1), 0) as excess_rows
from (
  select count(*) n from public.contact_leads
  where source = 'growth_contact' and service_type = 'growth_early_access'
  group by lower(btrim(email)) having count(*) > 1
) duplicates;

-- Approved change (run outside a transaction; do not run as part of the preflight):
-- CREATE UNIQUE INDEX CONCURRENTLY contact_leads_growth_early_access_email_uidx
-- ON public.contact_leads (lower(btrim(email)))
-- WHERE source = 'growth_contact' AND service_type = 'growth_early_access';

-- Verify validity and uniqueness without reading any records:
select i.indisvalid, i.indisunique, pg_get_indexdef(i.indexrelid)
from pg_index i
where i.indexrelid = to_regclass('public.contact_leads_growth_early_access_email_uidx');

-- If concurrent creation fails, inspect any invalid index before retrying.
-- Rollback requires separate approval:
-- DROP INDEX CONCURRENTLY public.contact_leads_growth_early_access_email_uidx;
