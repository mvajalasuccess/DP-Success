begin;

create or replace function private.diary_occurrence_authors(author_ids uuid[])
returns table (id uuid, full_name text)
language sql stable security definer set search_path = ''
as $$
  select p.id, nullif(btrim(p.full_name), '')
  from public.profiles p
  where (select private.has_app_access(auth.uid()))
    and p.id = any(author_ids)
    and exists (
      select 1 from public.employee_life_events e where e.created_by = p.id
    );
$$;

revoke all on function private.diary_occurrence_authors(uuid[]) from public, anon;
grant execute on function private.diary_occurrence_authors(uuid[]) to authenticated;

create or replace function public.diary_occurrence_authors(author_ids uuid[])
returns table (id uuid, full_name text)
language sql stable security invoker set search_path = ''
as $$
  select a.id, a.full_name from private.diary_occurrence_authors(author_ids) a;
$$;

revoke all on function public.diary_occurrence_authors(uuid[]) from public, anon;
grant execute on function public.diary_occurrence_authors(uuid[]) to authenticated;

commit;
