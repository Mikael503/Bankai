-- V2.2 — Licence 100 000 FCFA, maintenance 30 000 FCFA/an, inscription libre
-- et essai de 30 jours. Migration additive : aucune donnée existante n'est supprimée.

-- ---------------------------------------------------------------------------
-- 1. Plans tarifaires versionnés
-- ---------------------------------------------------------------------------
create table if not exists price_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null default 'licence',
  version integer not null check (version > 0),
  licence_xof integer not null check (licence_xof > 0),
  maintenance_xof integer not null check (maintenance_xof >= 0),
  maintenance_period_months integer not null default 12
    check (maintenance_period_months between 1 and 60),
  effective_from date not null default current_date,
  retired_at timestamptz,
  created_at timestamptz not null default now(),
  unique (code, version)
);

insert into price_plans (
  code, version, licence_xof, maintenance_xof, maintenance_period_months, effective_from
)
values ('licence', 1, 100000, 30000, 12, current_date)
on conflict (code, version) do nothing;

alter table price_plans enable row level security;

drop policy if exists price_plans_read on price_plans;
create policy price_plans_read on price_plans
  for select using (true);

grant select on price_plans to authenticated;
grant all on price_plans to service_role;

-- ---------------------------------------------------------------------------
-- 2. École : inscription libre, licence et conservation
-- ---------------------------------------------------------------------------
alter table schools
  add column if not exists whatsapp_phone_e164 text,
  add column if not exists director_name text,
  add column if not exists licence_paid_at timestamptz,
  add column if not exists maintenance_due_at date,
  add column if not exists deletion_marked_at date;

-- Un numéro WhatsApp ne peut être associé qu'à une seule école.
create unique index if not exists schools_whatsapp_unique_idx
  on schools (whatsapp_phone_e164)
  where whatsapp_phone_e164 is not null;

-- Une école par adresse e-mail.
create unique index if not exists profiles_email_unique_idx
  on profiles (lower(email))
  where email <> '';

-- ---------------------------------------------------------------------------
-- 3. Abonnement et factures
-- ---------------------------------------------------------------------------
alter table subscriptions
  add column if not exists plan_id uuid references price_plans(id) on delete set null,
  add column if not exists plan_version integer;

alter table subscription_invoices
  add column if not exists invoice_kind text not null default 'annual'
    check (invoice_kind in ('annual', 'licence', 'maintenance')),
  add column if not exists plan_id uuid references price_plans(id) on delete set null;

-- Une seule facture active par école, type et période (le libellé porte la période).
create unique index if not exists invoices_school_kind_label_idx
  on subscription_invoices (school_id, invoice_kind, academic_year_label)
  where invoice_kind in ('licence', 'maintenance') and status <> 'cancelled';

-- ---------------------------------------------------------------------------
-- 4. Journal des e-mails (idempotence)
-- ---------------------------------------------------------------------------
create table if not exists email_log (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  type text not null check (type in (
    'welcome',
    'trial_reminder_7',
    'trial_reminder_1',
    'trial_ended',
    'deletion_warning_30',
    'deletion_warning_7'
  )),
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  provider_message_id text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (school_id, type)
);

alter table email_log enable row level security;
-- Aucune politique : lecture et écriture réservées à la clé de service.
grant all on email_log to service_role;

-- ---------------------------------------------------------------------------
-- 5. Démarrage de l'essai à la confirmation de l'e-mail
-- ---------------------------------------------------------------------------
create or replace function public.start_trial_on_confirmation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email_confirmed_at is not null and old.email_confirmed_at is null then
    update schools s
    set trial_ends_at = (new.email_confirmed_at at time zone 'Africa/Porto-Novo')::date + 30
    from profiles p
    where p.id = new.id
      and s.id = p.school_id
      and s.trial_ends_at is null;
  end if;
  return new;
end;
$$;

drop trigger if exists auth_user_confirmed_start_trial on auth.users;
create trigger auth_user_confirmed_start_trial
  after update on auth.users
  for each row execute function public.start_trial_on_confirmation();

-- ---------------------------------------------------------------------------
-- 6. Inscription atomique : école + profil directeur
-- ---------------------------------------------------------------------------
create or replace function public.register_school_account(
  p_user_id uuid,
  p_school_name text,
  p_city text,
  p_director_name text,
  p_whatsapp text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_school_id uuid;
  v_email text;
begin
  if p_user_id is null then
    raise exception 'UTILISATEUR_MANQUANT';
  end if;
  if p_whatsapp is null or p_whatsapp = '' then
    raise exception 'WHATSAPP_MANQUANT';
  end if;

  select email into v_email from auth.users where id = p_user_id;
  if v_email is null then
    raise exception 'UTILISATEUR_INTROUVABLE';
  end if;

  if exists (select 1 from schools where whatsapp_phone_e164 = p_whatsapp) then
    raise exception 'WHATSAPP_DEJA_UTILISE';
  end if;
  if exists (select 1 from profiles where lower(email) = lower(v_email)) then
    raise exception 'EMAIL_DEJA_UTILISE';
  end if;

  insert into schools (
    name, city, phone, director_name, whatsapp_phone_e164,
    subscription_status, trial_ends_at
  )
  values (
    p_school_name, p_city, '', p_director_name, p_whatsapp,
    'trial', null
  )
  returning id into v_school_id;

  insert into profiles (id, school_id, full_name, email, role)
  values (p_user_id, v_school_id, p_director_name, v_email, 'director');

  insert into audit_log (user_id, school_id, action, entity, entity_id, details)
  values (
    p_user_id, v_school_id, 'school.register', 'school', v_school_id,
    jsonb_build_object('source', 'signup')
  );

  return v_school_id;
end;
$$;

revoke all on function public.register_school_account(uuid, text, text, text, text) from public;
grant execute on function public.register_school_account(uuid, text, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 7. Outbox : aucune insertion pour une école en essai ou en lecture seule
-- ---------------------------------------------------------------------------
create or replace function public.block_outbox_for_inactive_school()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status subscription_status;
begin
  select subscription_status into v_status from schools where id = new.school_id;
  if v_status = 'trial' or v_status = 'suspended' then
    raise exception 'OUTBOX_BLOQUEE_ABONNEMENT';
  end if;
  return new;
end;
$$;

drop trigger if exists outbox_block_inactive_school on outbox_messages;
create trigger outbox_block_inactive_school
  before insert on outbox_messages
  for each row execute function public.block_outbox_for_inactive_school();

-- ---------------------------------------------------------------------------
-- 8. Export et suppression : prise en compte de email_log
-- ---------------------------------------------------------------------------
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
    'subscription_alerts', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from subscription_alerts a where a.school_id = p_school_id),
    'email_log', (select coalesce(jsonb_agg(to_jsonb(e)), '[]'::jsonb) from email_log e where e.school_id = p_school_id)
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

  delete from email_log where school_id = p_school_id;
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

-- ---------------------------------------------------------------------------
-- 9. Privilèges explicites (projets Supabase sans privilèges par défaut)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to service_role;
