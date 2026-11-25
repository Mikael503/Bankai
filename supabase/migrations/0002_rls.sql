-- Row Level Security — isolation par école et contrôle des rôles

create or replace function public.current_school_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select school_id from public.profiles where id = auth.uid() limit 1;
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

create or replace function public.is_director()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'director'
  );
$$;

revoke all on function public.current_school_id() from public;
revoke all on function public.is_platform_admin() from public;
revoke all on function public.is_director() from public;
grant execute on function public.current_school_id() to authenticated;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.is_director() to authenticated;

alter table schools enable row level security;
alter table profiles enable row level security;
alter table platform_admins enable row level security;
alter table academic_years enable row level security;
alter table classes enable row level security;
alter table students enable row level security;
alter table guardians enable row level security;
alter table fee_items enable row level security;
alter table installments enable row level security;
alter table adjustments enable row level security;
alter table payments enable row level security;
alter table reminders enable row level security;
alter table audit_log enable row level security;

-- Schools
create policy "schools_select" on schools for select
using (id = public.current_school_id() or public.is_platform_admin());
create policy "schools_director_update" on schools for update
using (id = public.current_school_id() and public.is_director());
create policy "schools_admin_insert" on schools for insert
with check (public.is_platform_admin());

-- Profiles
create policy "profiles_select" on profiles for select
using (school_id = public.current_school_id() or id = auth.uid() or public.is_platform_admin());
create policy "profiles_director_write" on profiles for all
using (school_id = public.current_school_id() and public.is_director())
with check (school_id = public.current_school_id() and public.is_director());
create policy "profiles_admin_write" on profiles for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

-- Platform admins
create policy "platform_admins_select" on platform_admins for select
using (user_id = auth.uid() or public.is_platform_admin());
create policy "platform_admins_admin_write" on platform_admins for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

-- Academic years, classes, fee items : lecture secrétariat, écriture directeur
create policy "years_select" on academic_years for select
using (school_id = public.current_school_id() or public.is_platform_admin());
create policy "years_director_write" on academic_years for all
using (school_id = public.current_school_id() and public.is_director())
with check (school_id = public.current_school_id() and public.is_director());

create policy "classes_select" on classes for select
using (school_id = public.current_school_id() or public.is_platform_admin());
create policy "classes_director_write" on classes for all
using (school_id = public.current_school_id() and public.is_director())
with check (school_id = public.current_school_id() and public.is_director());

create policy "fees_select" on fee_items for select
using (school_id = public.current_school_id() or public.is_platform_admin());
create policy "fees_director_write" on fee_items for all
using (school_id = public.current_school_id() and public.is_director())
with check (school_id = public.current_school_id() and public.is_director());

-- Données quotidiennes : élèves, parents, échéances, ajustements
create policy "students_isolation" on students for all
using (school_id = public.current_school_id() or public.is_platform_admin())
with check (school_id = public.current_school_id() or public.is_platform_admin());

create policy "guardians_isolation" on guardians for all
using (school_id = public.current_school_id() or public.is_platform_admin())
with check (school_id = public.current_school_id() or public.is_platform_admin());

create policy "installments_isolation" on installments for all
using (school_id = public.current_school_id() or public.is_platform_admin())
with check (school_id = public.current_school_id() or public.is_platform_admin());

create policy "adjustments_isolation" on adjustments for all
using (school_id = public.current_school_id() or public.is_platform_admin())
with check (school_id = public.current_school_id() or public.is_platform_admin());

-- Paiements : aucune suppression, annulation seulement
create policy "payments_select" on payments for select
using (school_id = public.current_school_id() or public.is_platform_admin());
create policy "payments_insert" on payments for insert
with check (school_id = public.current_school_id());
create policy "payments_update" on payments for update
using (school_id = public.current_school_id())
with check (school_id = public.current_school_id());

create policy "reminders_isolation" on reminders for all
using (school_id = public.current_school_id() or public.is_platform_admin())
with check (school_id = public.current_school_id() or public.is_platform_admin());

create policy "audit_select" on audit_log for select
using (school_id = public.current_school_id() or public.is_platform_admin());
create policy "audit_insert" on audit_log for insert
with check (school_id = public.current_school_id() or public.is_platform_admin());
