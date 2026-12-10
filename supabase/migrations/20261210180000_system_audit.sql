begin;
create table if not exists public.system_audit_events (
 id bigint generated always as identity primary key,
 occurred_at timestamptz not null default clock_timestamp(),
 transaction_id text not null default txid_current()::text,
 actor_id uuid,
 actor_name text not null,
 actor_role text not null,
 source text not null,
 action text not null,
 entity text not null,
 record_id text,
 employee_id text,
 company_id text,
 before_data jsonb,
 after_data jsonb
);
alter table public.system_audit_events enable row level security;
revoke all on public.system_audit_events from public,anon,authenticated;
grant select on public.system_audit_events to authenticated;
drop policy if exists audit_admin_read on public.system_audit_events;
create policy audit_admin_read on public.system_audit_events for select to authenticated using ((select private.can_manage(auth.uid())));
create index if not exists system_audit_date_idx on public.system_audit_events(occurred_at desc,id desc);
create index if not exists system_audit_entity_idx on public.system_audit_events(entity,record_id,occurred_at desc);
create index if not exists system_audit_actor_idx on public.system_audit_events(actor_id,occurred_at desc);
-- Recursively omit secrets and medical/document content rather than store copies.
create or replace function private.audit_redact(v jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare result jsonb;
begin
 if v is null then return null; end if;
 if jsonb_typeof(v)='object' then
  select coalesce(jsonb_object_agg(k,case when k ~* '(password|senha|token|secret|credential|api.?key|authorization|fingerprint|^cid$|diagnos|cpf|rg$|cnpj|attachment|file_path|storage_path|signed_url|notes|description|observa|detail|content|metadata)' then to_jsonb('[Protegido]'::text) else private.audit_redact(val) end),'{}'::jsonb)
  into result from jsonb_each(v) as x(k,val);
  return result;
 elsif jsonb_typeof(v)='array' then
  select coalesce(jsonb_agg(private.audit_redact(val) order by ord),'[]'::jsonb) into result from jsonb_array_elements(v) with ordinality as x(val,ord);
  return result;
 end if;
 return v;
end; $$;
revoke all on function private.audit_redact(jsonb) from public,anon,authenticated;
create or replace function private.capture_system_audit() returns trigger
language plpgsql security definer set search_path='' as $$
declare b jsonb; a jsonb; v jsonb; uid uuid:=auth.uid(); uname text; urole text; src text; eid text; cid text;
begin
 if tg_op<>'INSERT' then b:=to_jsonb(old); end if;
 if tg_op<>'DELETE' then a:=to_jsonb(new); end if;
 if tg_op='UPDATE' and (b-'updated_at')=(a-'updated_at') then return new; end if;
 v:=coalesce(a,b);
 select p.full_name,case when p.role='convidado' then 'convidado_'||coalesce(to_jsonb(p)->>'guest_tier','junior') else p.role end
 into uname,urole from public.profiles p where p.id=uid;
 src:=case when uid is not null then 'Sessão autenticada' else 'Banco / serviço' end;
 eid:=coalesce(v->>'employee_id',case when tg_table_name='employees' then v->>'id' end);
 cid:=v->>'company_id';
 if cid is null and eid is not null then select e.company_id::text into cid from public.employees e where e.id::text=eid; end if;
 if tg_table_name in ('medical_certificates','attachments','employee_document_records','pj_documents','employee_life_events') then
   -- Only structural fields, no free text or medical content.
   if b is not null then select coalesce(jsonb_object_agg(k,val),'{}'::jsonb) into b from jsonb_each(b) x(k,val) where k in ('id','employee_id','person_id','company_id','start_date','end_date','due_date','status','days','certificate_type','created_by','updated_at','created_at','direction','score'); end if;
   if a is not null then select coalesce(jsonb_object_agg(k,val),'{}'::jsonb) into a from jsonb_each(a) x(k,val) where k in ('id','employee_id','person_id','company_id','start_date','end_date','due_date','status','days','certificate_type','created_by','updated_at','created_at','direction','score'); end if;
 end if;
 insert into public.system_audit_events(actor_id,actor_name,actor_role,source,action,entity,record_id,employee_id,company_id,before_data,after_data)
 values(uid,coalesce(uname,case when uid is null then 'Banco / serviço' else 'Usuário' end),coalesce(urole,'sistema'),src,tg_op,tg_table_name,coalesce(v->>'id',v->>'user_id',v->>'person_id'),eid,cid,private.audit_redact(b),private.audit_redact(a));
 if tg_op='DELETE' then return old; end if; return new;
end; $$;
revoke all on function private.capture_system_audit() from public,anon,authenticated;
do $$
declare t text;
begin
 foreach t in array array['app_settings','attachments','bank_hours','companies','company_settings','dashboard_competence_notes','dashboard_divergences','departments','employee_asset_access','employee_career_history','employee_checklist_instances','employee_checklist_steps','employee_checklist_templates','employee_document_catalog','employee_document_records','employee_document_requirements','employee_life_events','employees','historical_import_batches','historical_kpi_annotations','historical_kpi_data','holidays','manual_time_cards','medical_certificates','occurrence_types','occurrences','overtime_records','pj_contract_amounts','pj_document_catalog','pj_document_requirements','pj_documents','pj_people','pj_recesses','planning_events','point_closing_overrides','positions','profiles','system_settings','task_checklist_items','task_reminders','tasks','time_adjustments','time_periods','time_records','user_invites','user_roles','vacation_periods','work_schedules'] loop
  if to_regclass(format('public.%I',t)) is not null then
   execute format('drop trigger if exists dp_system_audit on public.%I',t);
   execute format('create trigger dp_system_audit after insert or update or delete on public.%I for each row execute function private.capture_system_audit()',t);
  end if;
 end loop;
end $$;
-- Frontend events are explicitly labeled, not equivalent to database evidence.
create or replace function public.log_system_activity(_action text,_entity text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); uname text; urole text;
begin
 if uid is null or not private.has_app_access(uid) then raise insufficient_privilege; end if;
 if _action not in ('LOGIN','EXPORT','ACCESS_DENIED') or _action is null or _entity is null or length(_entity)>100 or _entity !~ '^[a-zA-Z0-9_-]+$' then raise exception 'Evento inválido'; end if;
 select p.full_name,case when p.role='convidado' then 'convidado_'||coalesce(to_jsonb(p)->>'guest_tier','junior') else p.role end into uname,urole from public.profiles p where p.id=uid;
 insert into public.system_audit_events(actor_id,actor_name,actor_role,source,action,entity)
 values(uid,coalesce(uname,'Usuário'),coalesce(urole,'sistema'),'Aplicação (declarado)',_action,_entity);
end; $$;
revoke all on function public.log_system_activity(text,text) from public,anon;
grant execute on function public.log_system_activity(text,text) to authenticated;
notify pgrst,'reload schema';
commit;
