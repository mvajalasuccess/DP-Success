begin;
-- Keep the existing database write roles; guest tier is a protected access attribute.
alter table public.profiles add column if not exists guest_tier text not null default 'junior' check (guest_tier in ('master','junior'));
alter table public.profiles add column if not exists allowed_screens text[] not null default '{}';
alter table public.user_invites add column if not exists guest_tier text not null default 'junior' check (guest_tier in ('master','junior'));
alter table public.user_invites add column if not exists allowed_screens text[] not null default '{}';
-- Existing guests retain their operational access. Never modify protected administrator.
update public.profiles set guest_tier='master', allowed_screens=array['dashboard','kpis','comparativos','relatorios','fechamento-ponto','lancamentos','banco-horas','importar-cartao-ponto','ocorrencias','atestados','ponto-avulso','pagamentos','funcionarios','ferias','diario-ocorrencias','passivos','empresas','cargos','departamentos','jornadas-escalas','planejamento-mensal','tarefas']::text[] where role='convidado' and not is_protected_account;
update public.user_invites set guest_tier='master', allowed_screens=array['dashboard','kpis','comparativos','relatorios','fechamento-ponto','lancamentos','banco-horas','importar-cartao-ponto','ocorrencias','atestados','ponto-avulso','pagamentos','funcionarios','ferias','diario-ocorrencias','passivos','empresas','cargos','departamentos','jornadas-escalas','planejamento-mensal','tarefas']::text[] where role='convidado' and used_at is null;
create or replace function private.allowed_screen(_screen text)
returns boolean language sql stable security definer set search_path='' as $$
select private.can_manage(auth.uid()) or exists (
 select 1 from public.profiles p join public.user_roles r on r.user_id=p.id
 where p.id=auth.uid() and p.active and r.role='convidado' and _screen=any(p.allowed_screens));
$$;
revoke all on function private.allowed_screen(text) from public,anon;
grant execute on function private.allowed_screen(text) to authenticated;
create or replace function public.save_guest_access(_id uuid,_tier text,_screens text[])
returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.can_manage(auth.uid()) or _id=auth.uid() then raise insufficient_privilege; end if;
 if _tier is null or _tier not in ('master','junior') or _screens is null or array_position(_screens,null) is not null or not (_screens <@ array['dashboard','kpis','comparativos','relatorios','fechamento-ponto','lancamentos','banco-horas','importar-cartao-ponto','ocorrencias','atestados','ponto-avulso','pagamentos','funcionarios','ferias','diario-ocorrencias','passivos','empresas','cargos','departamentos','jornadas-escalas','planejamento-mensal','tarefas']::text[]) then raise exception 'Permissões inválidas'; end if;
 update public.profiles set guest_tier=_tier,allowed_screens=_screens
 where id=_id and not is_protected_account and role='convidado';
 if not found then raise exception 'Convidado não encontrado ou protegido'; end if;
end; $$;
revoke all on function public.save_guest_access(uuid,text,text[]) from public,anon;
grant execute on function public.save_guest_access(uuid,text,text[]) to authenticated;
create or replace function public.create_scoped_invite(_tier text,_screens text[])
returns public.user_invites language plpgsql security definer set search_path='' as $$
declare r public.user_invites;
begin
 if not private.can_manage(auth.uid()) then raise insufficient_privilege; end if;
 if _tier is null or _tier not in ('master','junior','administrador') or _screens is null or array_position(_screens,null) is not null or not (_screens <@ array['dashboard','kpis','comparativos','relatorios','fechamento-ponto','lancamentos','banco-horas','importar-cartao-ponto','ocorrencias','atestados','ponto-avulso','pagamentos','funcionarios','ferias','diario-ocorrencias','passivos','empresas','cargos','departamentos','jornadas-escalas','planejamento-mensal','tarefas']::text[]) then raise exception 'Permissões inválidas'; end if;
 insert into public.user_invites(token,role,created_by,expires_at,guest_tier,allowed_screens)
 values(encode(extensions.gen_random_bytes(32),'hex'),case when _tier='administrador' then 'administrador'::public.app_role else 'convidado'::public.app_role end,auth.uid(),now()+interval '7 days',case when _tier='master' then 'master' else 'junior' end,_screens) returning * into r;
 return r;
end; $$;
revoke all on function public.create_scoped_invite(text,text[]) from public,anon;
grant execute on function public.create_scoped_invite(text,text[]) to authenticated;
-- Existing trigger consumes the token; copy the scope in the same transaction.
create or replace function private.copy_invite_scope() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.used_at is null and new.used_at is not null and new.used_by is not null and new.role='convidado' then
 update public.profiles set guest_tier=new.guest_tier,allowed_screens=new.allowed_screens where id=new.used_by and not is_protected_account;
 end if;
 return new;
end; $$;
revoke all on function private.copy_invite_scope() from public,anon,authenticated;
drop trigger if exists copy_invite_scope on public.user_invites;
create trigger copy_invite_scope after update of used_at on public.user_invites for each row execute function private.copy_invite_scope();
create or replace function public.scoped_invite_info(_token text)
returns table(role text,status text) language sql stable security definer set search_path='' as $$
select case when i.role='administrador' then 'administrador' else 'convidado_'||i.guest_tier end,
case when i.canceled_at is not null then 'cancelado' when i.used_at is not null then 'utilizado' when i.expires_at<=now() then 'expirado' else 'pendente' end
from public.user_invites i where i.token=_token;
$$;
revoke all on function public.scoped_invite_info(text) from public;
grant execute on function public.scoped_invite_info(text) to anon,authenticated;
-- Restrictive policies: table-level scopes, including shared dependencies.
do $$
declare t record; scopes text[]; expr text;
begin
 for t in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and c.relname not in ('profiles','user_roles','user_invites') loop
 scopes := case
 when t.relname in ('companies','departments','positions','work_schedules','time_periods','holidays') then array['dashboard','kpis','comparativos','relatorios','fechamento-ponto','lancamentos','banco-horas','importar-cartao-ponto','ocorrencias','atestados','ponto-avulso','pagamentos','funcionarios','ferias','diario-ocorrencias','passivos','empresas','cargos','departamentos','jornadas-escalas','planejamento-mensal','tarefas']::text[]
 when t.relname='employees' then array['funcionarios','dashboard','kpis','comparativos','relatorios','fechamento-ponto','lancamentos','banco-horas','importar-cartao-ponto','ocorrencias','atestados','pagamentos','ferias','diario-ocorrencias','passivos','planejamento-mensal','tarefas']
 when t.relname in ('bank_hours','overtime_records','historical_kpi_data','point_closing_overrides') then array['dashboard','kpis','comparativos','relatorios','fechamento-ponto','lancamentos','banco-horas','pagamentos']
 when t.relname='planning_events' then array['planejamento-mensal']
 when t.relname='manual_time_cards' then array['ponto-avulso']
 when t.relname like 'task%' then array['tarefas','planejamento-mensal']
 when t.relname like 'vacation%' then array['ferias','passivos']
 when t.relname like 'pj_%' then array['funcionarios','diario-ocorrencias','planejamento-mensal','ferias','kpis']
 when t.relname like 'employee_document%' then array['diario-ocorrencias','planejamento-mensal']
 when t.relname like 'employee_%' then array['diario-ocorrencias']
 when t.relname in ('medical_certificates','attendance_occurrences','absences','day_offs') then array['atestados','ocorrencias','planejamento-mensal','dashboard','kpis','comparativos','relatorios','fechamento-ponto']
 when t.relname like 'dashboard_%' then array['dashboard','planejamento-mensal']
 else array[]::text[] end;
 -- Restrict only guest accounts, leaving administrator policies intact.
 execute format('alter table public.%I enable row level security',t.relname);
 execute format('drop policy if exists dp_screen_read_guard on public.%I',t.relname);
 execute format('create policy dp_screen_read_guard on public.%I as restrictive for select to authenticated using ((select private.can_manage(auth.uid())) or exists (select 1 from unnest(%L::text[]) s where private.allowed_screen(s)))',t.relname,scopes);
 end loop;
end $$;
drop policy if exists dp_diary_screen_guard on public.employee_life_events;
create policy dp_diary_screen_guard on public.employee_life_events as restrictive for insert to authenticated with check ((select private.allowed_screen('diario-ocorrencias')));
notify pgrst,'reload schema';
commit;
