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

commit;
