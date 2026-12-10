begin;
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
      else array[]::text[] end where id=_id;
  end if;
end; $$;
revoke all on function public.set_scoped_account_role(uuid,text) from public,anon;
grant execute on function public.set_scoped_account_role(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
