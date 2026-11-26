-- V2 — Envoi automatique WhatsApp, consentement, coûts et abonnements
-- À exécuter après 0001, 0002 et 0003. Aucune donnée n'est supprimée.

alter type subscription_status add value if not exists 'past_due';

create type auto_send_status as enum ('pending', 'approved', 'rejected');
create type outbox_status as enum ('scheduled', 'cancelled', 'sending', 'sent', 'delivered', 'read', 'failed');
create type consent_action as enum ('granted', 'withdrawn');
create type invoice_status as enum ('due', 'paid', 'cancelled');

create table school_messaging_settings (
  school_id uuid primary key references schools(id) on delete cascade,
  auto_enabled boolean not null default false,
  send_hour integer not null default 8 check (send_hour between 0 and 23),
  quiet_hours_start integer not null default 20 check (quiet_hours_start between 0 and 23),
  quiet_hours_end integer not null default 7 check (quiet_hours_end between 0 and 23),
  daily_cap integer not null default 20 check (daily_cap between 1 and 10000),
  monthly_cap integer not null default 100 check (monthly_cap between 1 and 100000),
  created_at timestamptz not null default now()
);

create table message_templates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  rule_key text not null check (rule_key in ('before_due', 'due_day', 'late', 'receipt')),
  provider_template_name text not null,
  language text not null default 'fr',
  variables text[] not null default '{}',
  approval_status auto_send_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (school_id, rule_key)
);

create table outbox_messages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  guardian_id uuid not null references guardians(id) on delete cascade,
  installment_id uuid references installments(id) on delete cascade,
  rule_key text not null check (rule_key in ('before_due', 'due_day', 'late', 'receipt')),
  idempotency_key text not null,
  scheduled_for timestamptz not null,
  status outbox_status not null default 'scheduled',
  provider_message_id text,
  attempts integer not null default 0 check (attempts between 0 and 3),
  last_error_code text,
  cost_estimate_xof integer not null default 0 check (cost_estimate_xof >= 0),
  message_text text not null,
  phone_e164 text not null,
  created_at timestamptz not null default now(),
  unique (school_id, idempotency_key)
);

create table message_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  outbox_message_id uuid not null references outbox_messages(id) on delete cascade,
  provider_event_id text not null unique,
  event_type text not null check (event_type in ('sent', 'delivered', 'read', 'failed')),
  error_code text,
  received_at timestamptz not null default now()
);

create table inbound_messages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  guardian_id uuid not null references guardians(id) on delete cascade,
  provider_event_id text not null unique,
  body text not null,
  is_opt_out boolean not null default false,
  received_at timestamptz not null default now()
);

create table consent_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  guardian_id uuid not null references guardians(id) on delete cascade,
  action consent_action not null,
  source text not null check (source in ('form', 'staff', 'inbound')),
  recorded_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table subscription_invoices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  amount_xof integer not null check (amount_xof >= 0),
  status invoice_status not null default 'due',
  gateway_reference text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);

create table gateway_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references schools(id) on delete cascade,
  invoice_id uuid references subscription_invoices(id) on delete cascade,
  provider_event_id text not null unique,
  event_type text not null,
  processed boolean not null default false,
  received_at timestamptz not null default now()
);

create table platform_settings (
  id boolean primary key default true check (id),
  global_sending_enabled boolean not null default false,
  message_rate_xof integer not null default 0,
  grace_days integer not null default 7 check (grace_days between 0 and 365),
  created_at timestamptz not null default now()
);

create table rate_limit_hits (
  key text not null,
  window_start integer not null,
  count integer not null default 1,
  primary key (key, window_start)
);

insert into platform_settings (id) values (true) on conflict do nothing;

create index outbox_school_status_scheduled_idx on outbox_messages (school_id, status, scheduled_for);
create index outbox_school_created_idx on outbox_messages (school_id, created_at desc);
create index message_events_school_received_idx on message_events (school_id, received_at desc);
create index inbound_school_received_idx on inbound_messages (school_id, received_at desc);
create index consent_school_created_idx on consent_events (school_id, created_at desc);
create index invoices_school_period_idx on subscription_invoices (school_id, period_start desc);

-- RLS : même modèle que la V1, par école. Les tables sans school_id restent serveur seul.
alter table school_messaging_settings enable row level security;
alter table message_templates enable row level security;
alter table outbox_messages enable row level security;
alter table message_events enable row level security;
alter table inbound_messages enable row level security;
alter table consent_events enable row level security;
alter table subscription_invoices enable row level security;
alter table gateway_events enable row level security;
alter table platform_settings enable row level security;
alter table rate_limit_hits enable row level security;

create policy school_messaging_settings_read on school_messaging_settings
  for select using (school_id = public.current_school_id() or public.is_platform_admin());
create policy school_messaging_settings_write on school_messaging_settings
  for all using (school_id = public.current_school_id() or public.is_platform_admin())
  with check (school_id = public.current_school_id() or public.is_platform_admin());

create policy message_templates_read on message_templates
  for select using (school_id = public.current_school_id() or public.is_platform_admin());
create policy message_templates_director_write on message_templates
  for all using (public.is_director() and school_id = public.current_school_id())
  with check (public.is_director() and school_id = public.current_school_id());

create policy outbox_read on outbox_messages
  for select using (school_id = public.current_school_id() or public.is_platform_admin());

create policy message_events_read on message_events
  for select using (school_id = public.current_school_id() or public.is_platform_admin());

create policy inbound_read on inbound_messages
  for select using (school_id = public.current_school_id() or public.is_platform_admin());

create policy consent_read on consent_events
  for select using (school_id = public.current_school_id() or public.is_platform_admin());
create policy consent_write on consent_events
  for insert with check (school_id = public.current_school_id() or public.is_platform_admin());

create policy invoices_read on subscription_invoices
  for select using (school_id = public.current_school_id() or public.is_platform_admin());

create policy gateway_events_read on gateway_events
  for select using (school_id = public.current_school_id() or public.is_platform_admin());

-- Limitation de débit atomique : la clé est déjà hachée côté application.
create or replace function public.consume_rate_limit(
  p_key text,
  p_window_start integer,
  p_max integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_count integer;
begin
  insert into rate_limit_hits (key, window_start, count)
  values (p_key, p_window_start, 1)
  on conflict (key, window_start) do update set count = rate_limit_hits.count + 1
  returning count into current_count;

  return current_count <= p_max;
end;
$$;

revoke all on function public.consume_rate_limit(text, integer, integer) from public;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;

-- Export et suppression : inclusion totale des tables V2 liées à une école.
create or replace function public.export_school_data(p_school_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Accès réservé à l’administration de la plateforme';
  end if;

  select jsonb_build_object(
    'school', (select to_jsonb(s) from schools s where s.id = p_school_id),
    'profiles', (select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from profiles p where p.school_id = p_school_id),
    'academic_years', (select coalesce(jsonb_agg(to_jsonb(y)), '[]'::jsonb) from academic_years y where y.school_id = p_school_id),
    'classes', (select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from classes c where c.school_id = p_school_id),
    'students', (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from students s where s.school_id = p_school_id),
    'guardians', (select coalesce(jsonb_agg(to_jsonb(g)), '[]'::jsonb) from guardians g where g.school_id = p_school_id),
    'fee_items', (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb) from fee_items f where f.school_id = p_school_id),
    'installments', (select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb) from installments i where i.school_id = p_school_id),
    'adjustments', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from adjustments a where a.school_id = p_school_id),
    'payments', (select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from payments p where p.school_id = p_school_id),
    'reminders', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from reminders r where r.school_id = p_school_id),
    'audit_log', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from audit_log a where a.school_id = p_school_id),
    'messaging_settings', (select coalesce(jsonb_agg(to_jsonb(m)), '[]'::jsonb) from school_messaging_settings m where m.school_id = p_school_id),
    'message_templates', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from message_templates t where t.school_id = p_school_id),
    'outbox_messages', (select coalesce(jsonb_agg(to_jsonb(o)), '[]'::jsonb) from outbox_messages o where o.school_id = p_school_id),
    'message_events', (select coalesce(jsonb_agg(to_jsonb(e)), '[]'::jsonb) from message_events e where e.school_id = p_school_id),
    'inbound_messages', (select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb) from inbound_messages i where i.school_id = p_school_id),
    'consent_events', (select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from consent_events c where c.school_id = p_school_id),
    'subscription_invoices', (select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb) from subscription_invoices i where i.school_id = p_school_id),
    'gateway_events', (select coalesce(jsonb_agg(to_jsonb(g)), '[]'::jsonb) from gateway_events g where g.school_id = p_school_id)
  ) into result;
  return result;
end;
$$;

create or replace function public.delete_school_data(p_school_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Accès réservé à l’administration de la plateforme';
  end if;

  delete from gateway_events where school_id = p_school_id;
  delete from message_events where school_id = p_school_id;
  delete from inbound_messages where school_id = p_school_id;
  delete from consent_events where school_id = p_school_id;
  delete from outbox_messages where school_id = p_school_id;
  delete from message_templates where school_id = p_school_id;
  delete from school_messaging_settings where school_id = p_school_id;
  delete from subscription_invoices where school_id = p_school_id;
  delete from audit_log where school_id = p_school_id;
  delete from reminders where school_id = p_school_id;
  delete from payments where school_id = p_school_id;
  delete from adjustments where school_id = p_school_id;
  delete from installments where school_id = p_school_id;
  delete from fee_items where school_id = p_school_id;
  delete from guardians where school_id = p_school_id;
  delete from students where school_id = p_school_id;
  delete from classes where school_id = p_school_id;
  delete from academic_years where school_id = p_school_id;
  delete from profiles where school_id = p_school_id;
  delete from schools where id = p_school_id;
end;
$$;

revoke all on function public.export_school_data(uuid) from public;
revoke all on function public.delete_school_data(uuid) from public;
grant execute on function public.export_school_data(uuid) to authenticated;
grant execute on function public.delete_school_data(uuid) to authenticated;
