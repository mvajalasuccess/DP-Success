begin;

create or replace function private.dashboard_divergence_author_name()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    (select nullif(btrim(p.full_name), '') from public.profiles p where p.id = (select auth.uid())),
    nullif(btrim(auth.jwt() ->> 'email'), ''),
    auth.uid()::text
  );
$$;

revoke all on function private.dashboard_divergence_author_name() from public, anon;
grant execute on function private.dashboard_divergence_author_name() to authenticated;

create table if not exists public.dashboard_divergences (
  id uuid primary key default gen_random_uuid(),
  screen text not null check (char_length(btrim(screen)) between 1 and 100),
  company text not null default '' check (char_length(company) <= 160),
  employee text not null default '' check (char_length(employee) <= 160),
  competence text not null default '' check (char_length(competence) <= 120),
  actual_value text not null default '' check (char_length(actual_value) <= 160),
  expected_value text not null default '' check (char_length(expected_value) <= 160),
  details text not null check (char_length(btrim(details)) between 1 and 2000),
  created_by uuid not null default auth.uid(),
  created_by_name text not null default private.dashboard_divergence_author_name(),
  created_at timestamptz not null default now()
);

create index if not exists dashboard_divergences_created_at_idx on public.dashboard_divergences (created_at desc, id desc);

alter table public.dashboard_divergences enable row level security;

revoke all on public.dashboard_divergences from public, anon, authenticated;
grant select on public.dashboard_divergences to authenticated;
grant insert (id, screen, company, employee, competence, actual_value, expected_value, details)
  on public.dashboard_divergences to authenticated;

drop policy if exists dashboard_divergences_admin_select on public.dashboard_divergences;
create policy dashboard_divergences_admin_select
  on public.dashboard_divergences for select to authenticated
  using ((select private.can_manage(auth.uid())));

drop policy if exists dashboard_divergences_admin_insert on public.dashboard_divergences;
create policy dashboard_divergences_admin_insert
  on public.dashboard_divergences for insert to authenticated
  with check (
    (select private.can_manage(auth.uid()))
    and created_by = (select auth.uid())
  );

commit;
