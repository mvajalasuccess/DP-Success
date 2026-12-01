begin;

alter table public.time_periods
  add column if not exists weekly_minutes integer
    check (weekly_minutes between 1 and 3600);

comment on column public.time_periods.weekly_minutes is
  'Carga semanal da competência em minutos. Nulo preserva a jornada do funcionário em competências antigas.';

-- Preserve os IDs e os vínculos existentes de dezembro e janeiro sempre que possível.
do $$
declare
  december_id uuid;
  january_id uuid;
  december_end date;
  january_start date;
begin
  lock table public.time_periods in share row exclusive mode;

  select id, end_date into december_id, december_end
  from public.time_periods
  where start_date = date '2026-11-21'
    and end_date in (date '2026-12-15', date '2026-12-20')
  order by end_date
  limit 1;

  select id, start_date into january_id, january_start
  from public.time_periods
  where start_date in (date '2026-12-16', date '2026-12-21')
    and end_date = date '2027-01-20'
  order by start_date
  limit 1;

  if exists (
    select 1 from public.time_periods
    where start_date <= date '2027-01-20' and end_date >= date '2026-11-21'
      and id is distinct from december_id and id is distinct from january_id
  ) then
    raise exception 'Há competências sobrepostas ao intervalo de transição. Revise os intervalos existentes antes de aplicar a migração.';
  end if;

  -- Totais fechados/importados do intervalo antigo podem abranger os dois recortes.
  -- A data de referência da importação do PDF representa o fechamento inteiro.
  if december_end = date '2026-12-20' and (
    exists (select 1 from public.time_periods where id = december_id and status = 'fechado')
    or exists (select 1 from public.point_closing_overrides where period_id = december_id)
    or exists (select 1 from public.historical_kpi_data where period_id = december_id)
    or exists (select 1 from public.overtime_records where period_id = december_id and (notes like '%[PDF_IMPORT:%' or notes like '%[XLSX_IMPORT:%'))
    or exists (select 1 from public.bank_hours where period_id = december_id and (
      kind = 'pagamento_he' or justification like '%[PDF_IMPORT:%' or justification like '%[XLSX_IMPORT:%'
    ))
  ) then
    raise exception 'O fechamento original de dezembro tem dados consolidados. Revise esses totais antes de dividir o período.';
  end if;

  if january_start = date '2026-12-21' and (
    exists (select 1 from public.time_periods where id = january_id and status = 'fechado')
    or exists (select 1 from public.point_closing_overrides where period_id = january_id)
    or exists (select 1 from public.historical_kpi_data where period_id = january_id)
    or exists (select 1 from public.bank_hours where period_id = january_id and kind = 'pagamento_he')
  ) then
    raise exception 'O fechamento original de janeiro tem dados consolidados. Revise esses totais antes de ampliar o período.';
  end if;

  if december_id is null then
    insert into public.time_periods (reference_year, reference_month, start_date, end_date, weekly_minutes)
    values (2026, 12, date '2026-11-21', date '2026-12-15', 2640)
    returning id into december_id;
  else
    update public.time_periods
    set end_date = date '2026-12-15', weekly_minutes = coalesce(weekly_minutes, 2640)
    where id = december_id;
  end if;

  if january_id is null then
    insert into public.time_periods (reference_year, reference_month, start_date, end_date, weekly_minutes)
    values (2027, 1, date '2026-12-16', date '2027-01-20', 2520)
    returning id into january_id;
  else
    update public.time_periods
    set start_date = date '2026-12-16', weekly_minutes = coalesce(weekly_minutes, 2520)
    where id = january_id;
  end if;

  if december_end = date '2026-12-20' then
    update public.time_records set period_id = january_id
    where period_id = december_id and work_date between date '2026-12-16' and date '2026-12-20';

    update public.overtime_records set period_id = january_id
    where period_id = december_id and reference_date between date '2026-12-16' and date '2026-12-20';

    update public.bank_hours set period_id = january_id
    where period_id = december_id and kind = 'debito'
      and entry_date between date '2026-12-16' and date '2026-12-20';

    update public.occurrences set period_id = january_id
    where period_id = december_id and occurrence_date between date '2026-12-16' and date '2026-12-20';
  end if;
end
$$;

commit;
