begin;
create table if not exists public.planning_events (
 id uuid primary key default gen_random_uuid(),
 title text not null check (length(btrim(title)) between 1 and 200),
 kind text not null check (kind in ('vacation','training','exam','task','other')),
 start_date date not null,
 end_date date not null check (end_date >= start_date),
 detail text not null default '',
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now()
);
alter table public.planning_events enable row level security;
revoke all on public.planning_events from public, anon, authenticated;
grant select, insert, update, delete on public.planning_events to authenticated;
drop policy if exists planning_read on public.planning_events;
create policy planning_read on public.planning_events for select to authenticated using ((select private.has_app_access(auth.uid())));
drop policy if exists planning_manage on public.planning_events;
create policy planning_manage on public.planning_events for all to authenticated using ((select private.can_manage(auth.uid()))) with check ((select private.can_manage(auth.uid())));
create index if not exists planning_events_dates_idx on public.planning_events(start_date,end_date);
notify pgrst, 'reload schema';
commit;
