-- Purge quotidienne des données V2 arrivées à expiration.
-- Messages entrants et événements : 90 jours ; consentements : 24 mois.
-- Appelée par le cron Vercel avec la clé service_role (auth.uid() absent) :
-- l'accès est donc réservé à service_role, comme pour consume_rate_limit.
create or replace function public.purge_expired_v2_data(
  p_events_days integer,
  p_consent_months integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from message_events
  where received_at < now() - (p_events_days || ' days')::interval;

  delete from inbound_messages
  where received_at < now() - (p_events_days || ' days')::interval;

  delete from gateway_events
  where received_at < now() - (p_events_days || ' days')::interval;

  delete from consent_events
  where created_at < now() - (p_consent_months || ' months')::interval;
end;
$$;

revoke all on function public.purge_expired_v2_data(integer, integer) from public;
grant execute on function public.purge_expired_v2_data(integer, integer) to service_role;
