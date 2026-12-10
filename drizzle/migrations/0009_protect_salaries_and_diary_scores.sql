-- Salary is readable only through the administrator-checked function below.
revoke select on public.employees from authenticated;
grant select (
  id, registration, full_name, cpf, birth_date, email, phone, hire_date,
  termination_date, position_id, department_id, manager_id, work_schedule_id,
  status, notes, is_demo, created_at, updated_at, company_id, gender,
  pension_amount
) on public.employees to authenticated;

create or replace function public.employee_compensation(p_employee_id uuid default null)
returns table(employee_id uuid, salary numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.can_manage(auth.uid()) then
    raise exception 'Acesso restrito a administradores ativos' using errcode = '42501';
  end if;
  return query
    select e.id, e.salary
    from public.employees e
    where p_employee_id is null or e.id = p_employee_id;
end;
$$;
revoke all on function public.employee_compensation(uuid) from public, anon;
grant execute on function public.employee_compensation(uuid) to authenticated, service_role;

-- Guests may keep creating their own manual informational notes, never scores.
alter policy employee_life_events_insert on public.employee_life_events
with check (
  (select private.can_manage(auth.uid()))
  or (
    (select private.has_role(auth.uid(), 'convidado'::public.app_role))
    and created_by = (select auth.uid())
    and source = 'manual'
    and source_reference is null
    and status = 'active'
    and void_reason is null
    and length(btrim(title)) > 0
    and direction = 'neutral'
    and score = 0
    and is_star = false
  )
);

drop policy if exists dp_guest_insert_guard on public.employee_life_events;
create policy dp_guest_insert_guard on public.employee_life_events
as restrictive for insert to authenticated
with check (
  (select private.can_manage(auth.uid()))
  or (
    (select private.has_role(auth.uid(), 'convidado'::public.app_role))
    and created_by = (select auth.uid())
    and source = 'manual'
    and source_reference is null
    and status = 'active'
    and void_reason is null
    and length(btrim(title)) > 0
    and direction = 'neutral'
    and score = 0
    and is_star = false
  )
);

notify pgrst, 'reload schema';