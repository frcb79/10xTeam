begin;

create table public.ghl_marketplace_receipts (
  digest text primary key,
  received_at timestamptz not null default now()
);
alter table public.ghl_marketplace_receipts enable row level security;
revoke all on public.ghl_marketplace_receipts from public, anon, authenticated, service_role;
grant select, insert on public.ghl_marketplace_receipts to service_role;

-- Receipt, heartbeat and scoped status transition commit or roll back together.
create function public.record_ghl_marketplace_webhook(
  p_company text, p_location text, p_digest text, p_event text, p_diagnostic text
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  next_status text := case p_event when 'AppointmentCreate' then 'call_booked' when 'INSTALL' then 'activated' end;
begin
  insert into public.ghl_marketplace_receipts(digest) values (p_digest)
    on conflict (digest) do nothing;
  if not found then return; end if;

  update public.ghl_sessions
    set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('lastWebhookAt', now(), 'lastWebhookEvent', p_event),
        updated_at = now()
    where company_id = p_company and location_id = p_location;

  if next_status is not null and p_diagnostic is not null then
    update public.diagnostic_records
      set status = next_status, payload = jsonb_set(payload, '{status}', to_jsonb(next_status)), updated_at = now()
      where id = p_diagnostic and company_id = p_company and location_id = p_location
        and (status in ('wizard_completed', 'call_pending') or (status = 'call_booked' and next_status = 'activated'));
  end if;
end $$;

revoke all on function public.record_ghl_marketplace_webhook(text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.record_ghl_marketplace_webhook(text,text,text,text,text) to service_role;
commit;
