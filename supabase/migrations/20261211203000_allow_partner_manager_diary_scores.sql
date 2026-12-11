begin;

alter policy employee_life_events_insert on public.employee_life_events
with check (
  (select private.can_manage(auth.uid()))
  or (select private.allowed_screen('diario-ocorrencias'))
);

alter policy dp_guest_insert_guard on public.employee_life_events
with check (
  (select private.can_manage(auth.uid())) or (
    (select private.allowed_screen('diario-ocorrencias'))
    and created_by = (select auth.uid())
    and source = 'manual'
    and source_reference is null
    and status = 'active'
    and void_reason is null
    and length(btrim(title)) > 0
    and (direction = 'positive' or not is_star)
    and score = case
      when direction = 'negative' or (direction = 'positive' and is_star) then 1
      else 0
    end
  )
);

commit;
