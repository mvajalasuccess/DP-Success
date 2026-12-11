begin;

-- Keep the database identifiers for existing accounts and invitations.
create or replace function private.manager_screen_keys()
returns text[] language sql immutable set search_path = '' as $$
  select array['dashboard','comparativos','banco-horas','ocorrencias','atestados',
    'ferias','planejamento-mensal','diario-ocorrencias']::text[];
$$;
revoke all on function private.manager_screen_keys() from public, anon, authenticated;

create or replace function private.is_partner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join public.user_roles r on r.user_id = p.id
    where p.id = auth.uid() and p.active and p.guest_tier = 'master' and r.role = 'convidado'
  );
$$;

create or replace function private.can_read_financials()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.can_manage(auth.uid()), false) or private.is_partner();
$$;
revoke all on function private.is_partner(), private.can_read_financials() from public, anon;
grant execute on function private.is_partner(), private.can_read_financials() to authenticated;

create or replace function private.allowed_screen(_screen text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.can_read_financials() or (
    _screen = any(private.manager_screen_keys()) and exists (
      select 1 from public.profiles p join public.user_roles r on r.user_id = p.id
      where p.id = auth.uid() and p.active and p.guest_tier = 'junior'
        and r.role = 'convidado' and _screen = any(p.allowed_screens)
    )
  );
$$;

create or replace function private.manager_scope(requested text[])
returns text[] language sql immutable set search_path = '' as $$
  select array(
    select distinct screen
    from unnest(coalesce(requested, array[]::text[]) || array['diario-ocorrencias']) as s(screen)
    where screen = any(private.manager_screen_keys())
    order by screen
  );
$$;
revoke all on function private.manager_scope(text[]) from public, anon, authenticated;

create or replace function private.normalize_manager_scope()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'convidado' and new.guest_tier = 'junior'
     and (tg_table_name = 'user_invites' or cardinality(new.allowed_screens) > 0) then
    new.allowed_screens := private.manager_scope(new.allowed_screens);
  end if;
  return new;
end;
$$;
revoke all on function private.normalize_manager_scope() from public, anon, authenticated;

drop trigger if exists normalize_manager_scope on public.profiles;
create trigger normalize_manager_scope before insert or update of allowed_screens, guest_tier
on public.profiles for each row execute function private.normalize_manager_scope();

drop trigger if exists normalize_manager_scope on public.user_invites;
create trigger normalize_manager_scope before insert or update of allowed_screens, guest_tier
on public.user_invites for each row execute function private.normalize_manager_scope();

-- Empty, unapproved profiles still have no access.
update public.profiles set allowed_screens = private.manager_scope(allowed_screens)
where role = 'convidado' and guest_tier = 'junior' and cardinality(allowed_screens) > 0
  and allowed_screens is distinct from private.manager_scope(allowed_screens);

update public.user_invites set allowed_screens = private.manager_scope(allowed_screens)
where role = 'convidado' and guest_tier = 'junior' and used_at is null
  and allowed_screens is distinct from private.manager_scope(allowed_screens);

create or replace function public.set_scoped_account_role(_id uuid, _tier text)
returns void language plpgsql security definer set search_path='' as $$
declare old_role text; old_tier text;
begin
  if not private.can_manage(auth.uid()) or _id is null or _id=auth.uid() then
    raise insufficient_privilege;
  end if;
  if _tier is null or _tier not in ('administrador','master','junior') then
    raise exception 'Perfil inválido.';
  end if;
  select p.role,p.guest_tier into old_role,old_tier from public.profiles p
  where p.id=_id and not p.is_protected_account for update;
  if not found then raise insufficient_privilege using message='Conta não encontrada ou protegida.'; end if;
  if _tier='administrador' then
    update public.user_roles set role='administrador'::public.app_role where user_id=_id;
    if not found then raise exception 'Perfil não encontrado.'; end if;
  else
    update public.user_roles set role='convidado'::public.app_role where user_id=_id and role<>'convidado'::public.app_role;
    update public.profiles set guest_tier=_tier,allowed_screens=case
      when old_role='convidado' and old_tier=_tier then allowed_screens
      when _tier='master' then array['dashboard','kpis','comparativos','relatorios','fechamento-ponto','lancamentos','banco-horas','importar-cartao-ponto','ocorrencias','atestados','ponto-avulso','pagamentos','funcionarios','ferias','diario-ocorrencias','passivos','empresas','cargos','departamentos','jornadas-escalas','planejamento-mensal','tarefas']::text[]
      else array['diario-ocorrencias']::text[] end where id=_id;
  end if;
end; $$;

-- Grant partner read access on existing application tables, with no extra write privileges.
-- Credentials, account management tables and legacy unredacted audit data stay protected.
do $$
declare item record;
begin
  for item in
    select tablename, qual from pg_policies
    where schemaname = 'public' and policyname = 'dp_screen_read_guard'
  loop
    if item.tablename not in ('profiles','user_roles','user_invites','audit_logs','app_settings',
                             'system_settings','company_settings') then
      if position('private.is_partner()' in item.qual) = 0 then
        execute format('alter policy dp_screen_read_guard on public.%I using ((select private.is_partner()) or (%s))',
          item.tablename, item.qual);
      end if;
      execute format('drop policy if exists dp_partner_read on public.%I', item.tablename);
      execute format('create policy dp_partner_read on public.%I for select to authenticated using ((select private.is_partner()))',
        item.tablename);
    end if;

    -- Diary insertion is handled separately. All other application writes require an administrator.
    if item.tablename <> 'employee_life_events' then
      execute format('drop policy if exists dp_profile_insert_guard on public.%I', item.tablename);
      execute format('create policy dp_profile_insert_guard on public.%I as restrictive for insert to authenticated with check ((select private.can_manage(auth.uid())))', item.tablename);
    end if;
    execute format('drop policy if exists dp_profile_update_guard on public.%I', item.tablename);
    execute format('create policy dp_profile_update_guard on public.%I as restrictive for update to authenticated using ((select private.can_manage(auth.uid()))) with check ((select private.can_manage(auth.uid())))', item.tablename);
    execute format('drop policy if exists dp_profile_delete_guard on public.%I', item.tablename);
    execute format('create policy dp_profile_delete_guard on public.%I as restrictive for delete to authenticated using ((select private.can_manage(auth.uid())))', item.tablename);
  end loop;
end;
$$;

-- The system audit table was created after the original screen policies.
drop policy if exists dp_partner_read on public.system_audit_events;
create policy dp_partner_read on public.system_audit_events
  for select to authenticated using ((select private.is_partner()));

-- The only write for either read-only profile is its own manual, non-scoring diary entry.
alter policy employee_life_events_insert on public.employee_life_events with check (
  (select private.can_manage(auth.uid())) or (select private.allowed_screen('diario-ocorrencias'))
);
alter policy dp_guest_insert_guard on public.employee_life_events with check (
  (select private.can_manage(auth.uid())) or (
    (select private.allowed_screen('diario-ocorrencias'))
    and created_by = (select auth.uid()) and source = 'manual'
    and source_reference is null and status = 'active' and void_reason is null
    and length(btrim(title)) > 0 and direction = 'neutral' and score = 0 and is_star = false
  )
);

-- Keep structured compensation out of the shared employee and overtime projections.
revoke select on public.employees, public.overtime_records from public, anon, authenticated;
revoke select (salary, pension_amount) on public.employees from public, anon, authenticated;
revoke select (estimated_value) on public.overtime_records from public, anon, authenticated;
grant select (id, registration, full_name, cpf, birth_date, email, phone, hire_date,
  termination_date, position_id, department_id, manager_id, work_schedule_id,
  status, notes, is_demo, created_at, updated_at, company_id, gender)
  on public.employees to authenticated;
grant select (id, employee_id, created_at, is_demo, launch_group_id, launch_type,
  minutes, notes, period_id, rate_percent, reference_date, time_record_id, updated_at)
  on public.overtime_records to authenticated;

create or replace function public.employee_compensation(p_employee_id uuid default null)
returns table(employee_id uuid, salary numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_read_financials() then raise insufficient_privilege; end if;
  return query select e.id, e.salary from public.employees e
    where p_employee_id is null or e.id = p_employee_id;
end;
$$;

create or replace function public.employee_pensions(p_employee_id uuid default null)
returns table(employee_id uuid, pension_amount numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_read_financials() then raise insufficient_privilege; end if;
  return query select e.id, e.pension_amount::numeric from public.employees e
    where p_employee_id is null or e.id = p_employee_id;
end;
$$;
revoke all on function public.employee_compensation(uuid), public.employee_pensions(uuid) from public, anon;
grant execute on function public.employee_compensation(uuid), public.employee_pensions(uuid) to authenticated;

-- Keep monetary data out of raw reads even when a table is shared with a safe screen.
do $$
declare table_name text;
begin
  foreach table_name in array array['bank_hours','pj_contract_amounts','employee_career_history','system_audit_events'] loop
    execute format('drop policy if exists dp_financial_read_guard on public.%I', table_name);
    execute format('create policy dp_financial_read_guard on public.%I as restrictive for select to authenticated using ((select private.can_read_financials()))', table_name);
  end loop;
end;
$$;

create or replace view public.bank_hours_read with (security_barrier = true) as
select b.id, b.employee_id, b.period_id, b.entry_date, b.minutes, b.kind,
       b.launch_group_id, b.adjustment_direction, b.created_at,
       case when (select private.can_read_financials()) then b.justification
            when b.justification like '[ESTORNADO]%' then '[ESTORNADO]'
            else null end as justification
from public.bank_hours b
where (select private.can_read_financials()) or (select private.allowed_screen('banco-horas'))
  or (select private.allowed_screen('dashboard')) or (select private.allowed_screen('comparativos'));

revoke all on public.bank_hours_read from public, anon, authenticated;
grant select on public.bank_hours_read to authenticated;

notify pgrst, 'reload schema';
commit;
