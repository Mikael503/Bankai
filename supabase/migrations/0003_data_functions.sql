-- Export et suppression complète des données d'une école (sur demande)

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
    'audit_log', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from audit_log a where a.school_id = p_school_id)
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
