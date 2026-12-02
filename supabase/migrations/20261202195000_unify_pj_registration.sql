begin;

-- Valores contratuais ficam separados do cadastro PJ consultado por convidados.
create table if not exists public.pj_contract_amounts (
  person_id uuid primary key references public.pj_people(id) on delete cascade,
  monthly_amount numeric(12, 2) check (
    monthly_amount is null or (monthly_amount >= 0 and monthly_amount <= 9999999999.99)
  )
);

alter table public.pj_contract_amounts enable row level security;
revoke all on public.pj_contract_amounts from public, anon, authenticated;
grant select, insert, update on public.pj_contract_amounts to authenticated;

drop policy if exists pj_contract_amounts_admin_select on public.pj_contract_amounts;
create policy pj_contract_amounts_admin_select
  on public.pj_contract_amounts for select to authenticated
  using ((select private.can_manage(auth.uid())));

drop policy if exists pj_contract_amounts_admin_insert on public.pj_contract_amounts;
create policy pj_contract_amounts_admin_insert
  on public.pj_contract_amounts for insert to authenticated
  with check ((select private.can_manage(auth.uid())));

drop policy if exists pj_contract_amounts_admin_update on public.pj_contract_amounts;
create policy pj_contract_amounts_admin_update
  on public.pj_contract_amounts for update to authenticated
  using ((select private.can_manage(auth.uid())))
  with check ((select private.can_manage(auth.uid())));

alter table public.pj_people
  add column if not exists gender text
    check (gender in ('feminino', 'masculino', 'outro'));

create or replace function public.save_pj_registration(
  p_person_id uuid,
  p_person jsonb,
  p_monthly_amount numeric,
  p_update_monthly_amount boolean
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $
declare
  saved_id uuid;
  person public.pj_people%rowtype;
begin
  if not coalesce(private.can_manage(auth.uid()), false) then
    raise exception 'Somente administradores podem salvar prestadores PJ.'
      using errcode = '42501';
  end if;

  person := pg_catalog.jsonb_populate_record(null::public.pj_people, p_person);

  if p_person_id is null then
    insert into public.pj_people (
      full_name, company_id, start_date, birth_date, gender, cnpj, activity, status, end_date
    ) values (
      person.full_name, person.company_id, person.start_date, person.birth_date, person.gender,
      person.cnpj, person.activity, person.status, person.end_date
    )
    returning id into saved_id;
  else
    update public.pj_people set
      full_name = person.full_name,
      company_id = person.company_id,
      start_date = person.start_date,
      birth_date = person.birth_date,
      gender = person.gender,
      cnpj = person.cnpj,
      activity = person.activity,
      status = person.status,
      end_date = person.end_date
    where id = p_person_id
    returning id into saved_id;

    if saved_id is null then
      raise exception 'Prestador PJ não encontrado.' using errcode = 'P0002';
    end if;
  end if;

  if p_update_monthly_amount then
    insert into public.pj_contract_amounts (person_id, monthly_amount)
    values (saved_id, p_monthly_amount)
    on conflict (person_id) do update
      set monthly_amount = excluded.monthly_amount;
  end if;

  return saved_id;
end;
$;

revoke all on function public.save_pj_registration(uuid, jsonb, numeric, boolean)
  from public, anon, authenticated;
grant execute on function public.save_pj_registration(uuid, jsonb, numeric, boolean)
  to authenticated;

commit;
