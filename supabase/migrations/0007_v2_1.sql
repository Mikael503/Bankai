-- V2.1 — Abonnement annuel par année scolaire. Additif : aucune donnée V2 n'est supprimée.

alter type subscription_status add value if not exists 'to_renew';

-- Les événements automatiques n'ont pas de compte Auth : audit_log.user_id devient nullable.
alter table audit_log alter column user_id drop not null;

-- Paramétrage plateforme : valeurs V2.1 validées.
alter table platform_settings
  add column if not exists price_per_student_annual_xof integer not null default 450
    check (price_per_student_annual_xof > 0),
  add column if not exists student_bracket_size integer not null default 50
    check (student_bracket_size > 0),
  add column if not exists minimum_bracket_students integer not null default 150
    check (minimum_bracket_students >= 0),
  add column if not exists bracket_change_threshold_percent integer not null default 20
    check (bracket_change_threshold_percent between 1 and 100),
  add column if not exists trial_days integer not null default 30
    check (trial_days > 0),
  add column if not exists refund_days integer not null default 30
    check (refund_days > 0),
  add column if not exists renewal_notice_days integer not null default 30
    check (renewal_notice_days > 0);

create table if not exists subscriptions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null unique references schools(id) on delete cascade,
  academic_year_id uuid references academic_years(id) on delete set null,
  academic_year_label text not null,
  status subscription_status not null default 'trial',
  trial_ends_at date,
  period_start date,
  period_end date,
  billed_students integer not null default 0 check (billed_students >= 0),
  billed_amount_xof integer not null default 0 check (billed_amount_xof >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end is null or period_start is null or period_end >= period_start)
);

create table if not exists school_billing_overrides (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null unique references schools(id) on delete cascade,
  price_per_student_annual_xof integer check (price_per_student_annual_xof > 0),
  student_bracket_size integer check (student_bracket_size > 0),
  minimum_bracket_students integer check (minimum_bracket_students >= 0),
  reason text not null check (char_length(reason) >= 10),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists subscription_alerts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  subscription_id uuid not null references subscriptions(id) on delete cascade,
  academic_year_label text not null,
  kind text not null check (kind = 'bracket_exceeded'),
  billed_students integer not null,
  actual_students integer not null,
  created_at timestamptz not null default now(),
  unique (subscription_id, academic_year_label, kind)
);

alter table subscription_invoices
  add column if not exists academic_year_label text,
  add column if not exists billed_students integer not null default 0,
  add column if not exists unit_price_xof integer not null default 0,
  add column if not exists bracket_size integer not null default 50,
  add column if not exists prorated boolean not null default false,
  add column if not exists refund_requested_at timestamptz,
  add column if not exists refunded_at timestamptz,
  add column if not exists is_annual boolean not null default false;

-- Les factures V2 historiques restent intactes ; elles reçoivent uniquement un libellé d'année.
-- Elles ne participent pas à l'unicité annuelle : seul le chemin V2.1 pose is_annual = true.
update subscription_invoices i
set academic_year_label = coalesce(
  (select y.label from academic_years y where y.school_id = i.school_id and y.is_current limit 1),
  'ANNEE-A-MIGRER'
)
where i.academic_year_label is null;

alter table subscription_invoices alter column academic_year_label set not null;

create unique index if not exists invoices_school_year_active_idx
  on subscription_invoices (school_id, academic_year_label)
  where is_annual and status <> 'cancelled';

create index if not exists subscriptions_school_year_idx on subscriptions (school_id, academic_year_label);
create index if not exists subscription_alerts_school_idx on subscription_alerts (school_id, created_at desc);

-- Le montant d'une facture est figé dès sa création, y compris pour la passerelle.
create or replace function public.subscription_invoice_amount_immutable()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.amount_xof <> old.amount_xof then
    raise exception 'Le montant d''une facture est figé';
  end if;
  return new;
end;
$$;

drop trigger if exists subscription_invoices_amount_immutable on subscription_invoices;
create trigger subscription_invoices_amount_immutable
  before update on subscription_invoices
  for each row execute function public.subscription_invoice_amount_immutable();

alter table subscriptions enable row level security;
alter table school_billing_overrides enable row level security;
alter table subscription_alerts enable row level security;

drop policy if exists subscriptions_read on subscriptions;
create policy subscriptions_read on subscriptions
  for select using (school_id = public.current_school_id() or public.is_platform_admin());

drop policy if exists school_billing_overrides_read on school_billing_overrides;
create policy school_billing_overrides_read on school_billing_overrides
  for select using (school_id = public.current_school_id() or public.is_platform_admin());

drop policy if exists subscription_alerts_read on subscription_alerts;
create policy subscription_alerts_read on subscription_alerts
  for select using (school_id = public.current_school_id() or public.is_platform_admin());

-- Aucune politique d'écriture : les écritures V2.1 passent par la clé de service et submitV2Action.
grant select on subscriptions, school_billing_overrides, subscription_alerts to authenticated;
grant all on subscriptions, school_billing_overrides, subscription_alerts to service_role;

-- Backfill idempotent des écoles existantes, sans écraser un abonnement V2.1 déjà présent.
-- Appelé par le script avec la clé service_role (auth.uid() absent) : l'accès est donc
-- réservé à service_role par les grants ci-dessous, comme pour purge_expired_v2_data.
create or replace function public.apply_v2_1_backfill()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_schools integer;
  v_created integer;
begin
  insert into subscriptions (
    school_id, academic_year_id, academic_year_label, status,
    trial_ends_at, period_start, period_end, billed_students, billed_amount_xof
  )
  select
    s.id,
    y.id,
    coalesce(y.label, 'ANNEE-A-MIGRER'),
    s.subscription_status,
    s.trial_ends_at,
    coalesce(y.start_date, s.created_at::date),
    coalesce(s.trial_ends_at, y.end_date, s.created_at::date + 365),
    (select count(*)::integer from students st where st.school_id = s.id and st.status = 'active'),
    coalesce(
      (select i.amount_xof from subscription_invoices i
       where i.school_id = s.id and i.status = 'paid'
       order by i.period_start desc limit 1),
      0
    )
  from schools s
  left join lateral (
    select id, label, start_date, end_date
    from academic_years y
    where y.school_id = s.id and y.is_current
    order by y.start_date desc
    limit 1
  ) y on true
  on conflict (school_id) do nothing;
  get diagnostics v_created = row_count;

  select count(*) into v_schools from schools;
  return jsonb_build_object('schools', v_schools, 'subscriptions_created', v_created);
end;
$$;

revoke all on function public.apply_v2_1_backfill() from public;
grant execute on function public.apply_v2_1_backfill() to service_role;

-- Export et suppression : prise en compte des objets V2.1 liés à une école.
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
    'gateway_events', (select coalesce(jsonb_agg(to_jsonb(g)), '[]'::jsonb) from gateway_events g where g.school_id = p_school_id),
    'subscriptions', (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from subscriptions s where s.school_id = p_school_id),
    'school_billing_overrides', (select coalesce(jsonb_agg(to_jsonb(o)), '[]'::jsonb) from school_billing_overrides o where o.school_id = p_school_id),
    'subscription_alerts', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from subscription_alerts a where a.school_id = p_school_id)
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

  delete from subscription_alerts where school_id = p_school_id;
  delete from school_billing_overrides where school_id = p_school_id;
  delete from subscriptions where school_id = p_school_id;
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
