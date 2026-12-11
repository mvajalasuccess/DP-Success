begin;

-- Keep occurrence types available to the two screens that join on this lookup.
alter policy dp_screen_read_guard on public.occurrence_types
  using ((select private.allowed_screen('ocorrencias')) or (select private.allowed_screen('atestados')));

-- Each screen reads only its own operational occurrence types.
alter policy dp_screen_read_guard on public.occurrences
  using (
    (select private.can_manage(auth.uid())) or exists (
      select 1 from public.occurrence_types t
      where t.id = occurrence_type_id and (
        (t.code = 'declaracao_horas' and (select private.allowed_screen('atestados'))) or
        (t.code in ('falta_justificada', 'falta_injustificada', 'folga_abonada', 'folga_descontada')
          and (select private.allowed_screen('ocorrencias')))
      )
    )
  );

-- Restore the permissive read rule if an older deployment retained only the RH rule.
drop policy if exists attendance_screen_certificate_select on public.medical_certificates;
create policy attendance_screen_certificate_select on public.medical_certificates
  for select to authenticated using ((select private.allowed_screen('atestados')));

-- Expose separate projections so access to absences never grants access to clinical annotations.
create or replace view public.attendance_absence_history with (security_barrier = true) as
select h.id, h.employee_id, h.employee_name, h.registration, h.period_id, h.period_start, h.period_end,
       h.reference_year, h.reference_month, h.absence_quantity,
       a.absence_display_date, a.absence_display_end_date, a.absence_display_type,
       a.absence_display_quantity, a.absence_display_justification, a.absence_display_notes
from public.historical_kpi_data h
left join public.historical_kpi_annotations a on a.historical_kpi_data_id = h.id
where h.absence_quantity > 0 and (select private.allowed_screen('ocorrencias'));

create or replace view public.attendance_certificate_history with (security_barrier = true) as
select h.id, h.employee_id, h.employee_name, h.registration, h.period_id,
       h.reference_year, h.reference_month, h.certificate_minutes, h.declaration_minutes,
       a.certificate_type, a.certificate_cid, a.certificate_display_start, a.certificate_display_end,
       a.certificate_display_days, a.certificate_display_notes, a.certificate_details,
       a.declaration_observation, a.declaration_display_start, a.declaration_display_end,
       a.declaration_display_minutes, a.declaration_display_reason, a.declaration_details
from public.historical_kpi_data h
left join public.historical_kpi_annotations a on a.historical_kpi_data_id = h.id
where (h.certificate_minutes > 0 or h.declaration_minutes > 0)
  and (select private.allowed_screen('atestados'));

revoke all on public.attendance_absence_history, public.attendance_certificate_history
  from public, anon, authenticated;
grant select on public.attendance_absence_history, public.attendance_certificate_history to authenticated;

notify pgrst, 'reload schema';
commit;
