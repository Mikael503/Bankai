-- Migration 0010 : espace parent en lecture seule.
-- Le code est remis par l'école, haché avec un sel (scrypt) et jamais stocké en
-- clair. Une empreinte HMAC permet d'imposer l'unicité sans conserver le code.
-- RLS fermée : la lecture et l'écriture passent uniquement par le serveur.
-- À exécuter dans l'éditeur SQL Supabase.

-- ---------------------------------------------------------------------------
-- 1. Table des accès parent
-- ---------------------------------------------------------------------------
create table if not exists parent_access (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  guardian_id uuid not null references guardians(id) on delete cascade,
  phone_e164 text not null,
  code_hash text not null,
  code_fingerprint text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_used_at timestamptz,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  unique (school_id, guardian_id)
);

create index if not exists parent_access_school_idx
  on parent_access (school_id);

create index if not exists parent_access_phone_idx
  on parent_access (phone_e164);

-- ---------------------------------------------------------------------------
-- 2. RLS fermée : le parent n'a aucun accès direct à la base.
--    La page /parent passe par le serveur, jamais par le client anon.
-- ---------------------------------------------------------------------------
alter table parent_access enable row level security;

revoke all on table parent_access from anon, authenticated;
grant select, insert, update, delete on table parent_access to service_role;

-- ---------------------------------------------------------------------------
-- 3. Export et suppression : même traitement que les reçus.
--    Les hachages du code ne sortent pas dans l'export.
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
    raise exception 'Accès réservé à l''administration de la plateforme';
  end if;

  select jsonb_build_object(
    'school', (select to_jsonb(s) from schools s where s.id = p_school_id),
    'profiles', (select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from profiles p where p.school_id = p_school_id),
    'academic_years', (select coalesce(jsonb_agg(to_jsonb(y)), '[]'::jsonb) from academic_years y where y.school_id = p_school_id),
    'classes', (select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from classes c where c.school_id = p_school_id),
    'students', (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from students s where s.school_id = p_school_id),
    'guardians', (select coalesce(jsonb_agg(to_jsonb(g)), '[]'::jsonb) from guardians g where g.school_id = p_school_id),
    'parent_access', (
      select coalesce(
        jsonb_agg(to_jsonb(a) - 'code_hash' - 'code_fingerprint'),
        '[]'::jsonb
      )
      from parent_access a
      where a.school_id = p_school_id
    ),
    'fee_items', (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb) from fee_items f where f.school_id = p_school_id),
    'installments', (select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb) from installments i where i.school_id = p_school_id),
    'adjustments', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from adjustments a where a.school_id = p_school_id),
    'payments', (select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from payments p where p.school_id = p_school_id),
    'payment_receipts', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from payment_receipts r where r.school_id = p_school_id),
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
    raise exception 'Accès réservé à l''administration de la plateforme';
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
  delete from parent_access where school_id = p_school_id;
  delete from payment_receipts where school_id = p_school_id;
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
