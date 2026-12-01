import { ArrowLeft, CalendarDays, CheckCircle2, LockKeyhole, Plus, Trash2, Pencil, Save, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { countWorkingWeekdays } from "@/lib/feriados";
import { dailyMinutesForPeriod, defaultWeeklyMinutes, overtimeDivisorForPeriod, spansScheduleTransition, standardPeriodRange, todayInSaoPaulo } from "@/lib/period-schedule";
import { CompanyFilter } from "@/components/company-filter";

import { ScreenBrand } from "@/components/screen-brand";
type Period = {
  id: string;
  reference_year: number;
  reference_month: number;
  start_date: string;
  end_date: string;
  weekly_minutes?: number | null;
  status: "aberto" | "em_conferencia" | "fechado";
};

function defaultRange() {
  const [year, month, day] = todayInSaoPaulo().split("-").map(Number);
  const firstDayOfNextPeriod = month === 12 && year === 2026 ? 16 : 21;
  const reference = new Date(Date.UTC(year, month - 1 + Number(day >= firstDayOfNextPeriod), 1));
  return standardPeriodRange(reference.getUTCFullYear(), reference.getUTCMonth() + 1);
}

function formatDate(value: string) {
  if (!value) return "-";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function minutesToHHMM(minutes: number | null | undefined) {
  const total = Math.max(0, Math.round(Number(minutes || 0)));
  return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}
function hhmmToMinutes(value: string) {
  const match = String(value || "").trim().match(/^(\d+):(\d{1,2})$/);
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}
function periodName(p: Period) {
  // Exibição excepcional do fechamento de janeiro/2026.
  // Mantém os valores reais do registro e todos os cálculos intactos.
  if (Number(p.reference_year) === 2026 && Number(p.reference_month) === 1 && p.end_date === "2026-01-20") {
    return "Competência 11/12/2025 → 20/01/2026";
  }
  return `Competência ${formatDate(p.start_date)} → ${formatDate(p.end_date)}`;
}

export function PointClosing() {
  const [periods, setPeriods] = useState<Period[]>([]);
  const [companyFilter, setCompanyFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [rangeMode, setRangeMode] = useState<"padrao" | "personalizado">("padrao");
  const [startDate, setStartDate] = useState(defaultRange().start);
  const [endDate, setEndDate] = useState(defaultRange().end);
  const [weeklyHoursInput, setWeeklyHoursInput] = useState<string | null>(null);
  const weeklyHours = weeklyHoursInput ?? String(defaultWeeklyMinutes(startDate) / 60);
  const weeklyMinutes = Math.round(Number(weeklyHours) * 60);
  const [selectedPeriod, setSelectedPeriod] = useState<Period | null>(null);
  const [historicalRows, setHistoricalRows] = useState<any[]>([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [editingRow, setEditingRow] = useState<any | null>(null);
  const [rowsSource, setRowsSource] = useState<"historical" | "manual">("historical");
  const [rowSaving, setRowSaving] = useState(false);
  const [canEditOfficialCorrections, setCanEditOfficialCorrections] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    const { data, error } = await supabase
      .from("time_periods")
      .select("*")
      .order("end_date", { ascending: false });

    if (error) setError(error.message);
    else setPeriods((data ?? []) as Period[]);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    let active = true;
    async function loadCorrectionPermission() {
      const { data: userResult } = await supabase.auth.getUser();
      const userId = userResult.user?.id;
      if (!userId) {
        if (active) setCanEditOfficialCorrections(false);
        return;
      }
      const { data, error } = await (supabase as any)
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);
      const roles = (data ?? []).map((item: any) => String(item.role));
      if (active) {
        setCanEditOfficialCorrections(!error && (roles.includes("administrador") || roles.includes("rh")));
      }
    }
    void loadCorrectionPermission();
    return () => { active = false; };
  }, []);

  async function openPeriod(p: Period) {
    setSelectedPeriod(p);
    setEditingRow(null);
    setLoadingRows(true);
    setError("");

    const { data: historical, error: historicalError } = await supabase.from("historical_kpi_data")
      .select("id,employee_id,registration,employee_name,department_name,position_name,expected_minutes,worked_minutes,absence_quantity,certificate_minutes,declaration_minutes,allowance_minutes,debit_minutes,he_60_minutes,he_60_night_minutes,he_100_minutes,he_20_minutes,interjornada_minutes")
      .eq("period_id", p.id)
      .order("employee_name", { ascending: true });

    if (historicalError) {
      setError(historicalError.message);
      setHistoricalRows([]);
      setLoadingRows(false);
      return;
    }

    // A BASE histórica pode ter linhas sem employee_id. Sem vínculo, o salvamento
    // retornava silenciosamente sem gravar a correção e ela sumia ao atualizar.
    // Resolvemos pelo nome completo normalizado primeiro e pela matrícula somente
    // quando ela identifica um único funcionário.
    const { data: employeeLookup, error: employeeLookupError } = await supabase
      .from("employees")
      .select("id,full_name,registration,company_id");
    if (employeeLookupError) {
      setError("Não foi possível vincular os registros históricos aos funcionários: " + employeeLookupError.message);
      setHistoricalRows([]);
      setLoadingRows(false);
      return;
    }

    const normalizeIdentity = (value: unknown) =>
      String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
    const resolveHistoricalEmployeeId = (row: any): string | null => {
      if (row.employee_id) return String(row.employee_id);
      const historicalName = normalizeIdentity(row.employee_name);
      const nameMatches = (employeeLookup ?? []).filter((employee: any) =>
        normalizeIdentity(employee.full_name) === historicalName
      );
      if (nameMatches.length === 1) return String(nameMatches[0]!.id);

      const registration = String(row.registration ?? "").trim();
      if (registration) {
        const registrationMatches = (employeeLookup ?? []).filter((employee: any) =>
          String(employee.registration ?? "").trim() === registration
        );
        if (registrationMatches.length === 1) return String(registrationMatches[0]!.id);
      }
      return null;
    };
    const employeeCompanyById = new Map((employeeLookup ?? []).map((employee: any) => [String(employee.id), employee.company_id ?? null]));
    const historicalWithEmployeeIds = (historical ?? []).map((row: any) => {
      const employeeId = resolveHistoricalEmployeeId(row);
      return employeeId ? { ...row, employee_id: employeeId, company_id: employeeCompanyById.get(employeeId) ?? null } : row;
    });

    const { data: overrideRows, error: overrideError } = await (supabase as any)
      .from("point_closing_overrides")
      .select("period_id,employee_id,expected_minutes,worked_minutes,absence_quantity,certificate_minutes,declaration_minutes,allowance_minutes,debit_minutes,he_60_minutes,he_60_night_minutes,he_100_minutes,he_20_minutes,interjornada_minutes")
      .eq("period_id", p.id);

    // Nunca ignorar silenciosamente falhas ao ler as correções persistidas:
    // isso fazia a tela exibir a BASE novamente após atualizar, mesmo quando
    // a origem do problema era permissão ou falha de leitura da tabela.
    const overrideErrorMessage = String(overrideError?.message ?? "");
    const overrideTableMissing = Boolean(overrideError && (
      ["42P01", "PGRST205"].includes(String(overrideError.code ?? "")) ||
      /relation .*point_closing_overrides.* does not exist|could not find the table .*point_closing_overrides.*schema cache/i.test(overrideErrorMessage)
    ));
    if (overrideError && !overrideTableMissing) {
      setError("Não foi possível carregar os ajustes salvos da competência: " + overrideErrorMessage);
      setHistoricalRows([]);
      setLoadingRows(false);
      return;
    }
    if (overrideTableMissing) {
      setError("A tabela de correções persistentes não está disponível no Supabase. Os valores históricos foram preservados, mas as correções não podem ser salvas até aplicar a migração point_closing_overrides.");
    }

    const overrides = (overrideRows ?? []) as any[];
    const overrideByEmployee = new Map(overrides.map((row: any) => [String(row.employee_id), row]));
    const applyOverride = (row: any) => {
      const resolvedEmployeeId = resolveHistoricalEmployeeId(row);
      const override = resolvedEmployeeId ? overrideByEmployee.get(resolvedEmployeeId) : undefined;
      return {
        ...row,
        ...(resolvedEmployeeId ? { employee_id: resolvedEmployeeId } : {}),
        ...(override ? { ...override, employee_id: resolvedEmployeeId, has_manual_override: true } : {}),
      };
    };

    // A BASE histórica foi importada somente até a competência de julho/2026.
    // A partir de agosto/2026, o fechamento deve sempre usar os dados atuais
    // do DP-Success, mesmo que existam registros históricos antigos para a mesma
    // competência. Isso garante que funcionários inativos que participaram da
    // competência continuem aparecendo.
    const HISTORICAL_CUTOFF = "2026-07-20";
    if (p.end_date <= HISTORICAL_CUTOFF && (historical ?? []).length > 0) {
      // Para competências históricas importadas, os valores oficiais da BASE
      // precisam ser exibidos como foram importados. Não devemos substituir
      // toda a competência por um recálculo da fonte operacional só porque
      // algum funcionário atual não aparece na BASE.
      setRowsSource("historical");
      setHistoricalRows(historicalWithEmployeeIds.map(applyOverride));
      setLoadingRows(false);
      return;
    }

    // Competências criadas manualmente não possuem historical_kpi_data.
    // Para elas, montamos a mesma visão diretamente dos lançamentos atuais
    // do DP-Success, consolidando todos os funcionários da competência.
    const [
      { data: employeeRows, error: employeeError },
      { data: timeRows, error: timeError },
      { data: overtimeRows, error: overtimeError },
      { data: occurrenceRows, error: occurrenceError },
      { data: debitRows, error: debitError },
      { data: certificateRows, error: certificateError },
      { data: scheduleRows, error: scheduleError },
      { data: holidayRows, error: holidayError },
    ] = await Promise.all([
      supabase.from("employees")
        .select("id,full_name,registration,department_id,position_id,hire_date,termination_date,status,work_schedule_id,company_id,departments(name),positions(name)")
        .order("full_name"),
      supabase.from("time_records")
        .select("employee_id,period_id,expected_minutes,worked_minutes")
        .eq("period_id", p.id),
      supabase.from("overtime_records")
        .select("employee_id,period_id,minutes,launch_type")
        .eq("period_id", p.id),
      supabase.from("occurrences")
        .select("employee_id,period_id,quantity,unit,occurrence_types(code)")
        .eq("period_id", p.id),
      supabase.from("bank_hours")
        .select("employee_id,period_id,minutes,kind")
        .eq("period_id", p.id)
        .eq("kind", "debito"),
      supabase.from("medical_certificates")
        .select("employee_id,start_date,end_date,days")
        .lte("start_date", p.end_date)
        .gte("end_date", p.start_date),
      supabase.from("work_schedules")
        .select("id,weekly_minutes"),
      supabase.from("holidays")
        .select("holiday_date")
        .eq("is_demo", false),
    ]);

    if (employeeError || timeError || overtimeError || occurrenceError || debitError || certificateError || scheduleError || holidayError) {
      setError(
        employeeError?.message ??
        timeError?.message ??
        overtimeError?.message ??
        occurrenceError?.message ??
        debitError?.message ??
        certificateError?.message ??
        scheduleError?.message ??
        holidayError?.message ??
        "Não foi possível carregar a visão da competência."
      );
      setHistoricalRows([]);
      setLoadingRows(false);
      return;
    }

    const additionalHolidayDates = new Set(
      (holidayRows ?? []).map((row: any) => String(row.holiday_date).slice(0, 10)),
    );

    const inCompetence = (employee: any) =>
      (!employee.hire_date || employee.hire_date <= p.end_date) &&
      (!employee.termination_date || employee.termination_date >= p.start_date);

    // O status atual não pode excluir quem participou da competência.
    // Ex.: João Victor Lima e Leandro Ricci podem estar inativos hoje,
    // mas devem continuar na competência de agosto/setembro se estavam
    // contratados durante o período.
    const employeesInPeriod = (employeeRows ?? []).filter((e: any) =>
      inCompetence(e)
    );

    const scheduleWeeklyMinutes = new Map(
      (scheduleRows ?? []).map((schedule: any) => [String(schedule.id), Number(schedule.weekly_minutes || 0)]),
    );
    const dailyMinutesForEmployee = (employee: any) => {
      const weekly = employee.work_schedule_id
        ? (scheduleWeeklyMinutes.get(String(employee.work_schedule_id)) ?? 0)
        : 0;
      return dailyMinutesForPeriod(p, weekly);
    };
    const expectedMinutesForEmployee = (employee: any) => {
      const effectiveStart = employee.hire_date && employee.hire_date > p.start_date
        ? employee.hire_date
        : p.start_date;
      const effectiveEnd = employee.termination_date && employee.termination_date < p.end_date
        ? employee.termination_date
        : p.end_date;
      if (effectiveStart > effectiveEnd) return 0;
      const workingDays = countWorkingWeekdays(effectiveStart, effectiveEnd, additionalHolidayDates);
      return Math.round(workingDays * dailyMinutesForEmployee(employee));
    };

    const expectedByEmployee = new Map<string, number>();
    for (const employee of employeesInPeriod) {
      expectedByEmployee.set(employee.id, expectedMinutesForEmployee(employee));
    }

    // Agrupa os registros uma única vez. Antes, cada funcionário percorria
    // todas as linhas de ocorrências/atestados/débitos/HE, o que crescia
    // desnecessariamente com o volume da competência.
    const groupByEmployee = (items: any[]) => {
      const map = new Map<string, any[]>();
      for (const item of items) {
        const key = String(item.employee_id);
        const list = map.get(key);
        if (list) list.push(item);
        else map.set(key, [item]);
      }
      return map;
    };
    const occurrenceByEmployee = groupByEmployee(occurrenceRows ?? []);
    const certificateByEmployee = groupByEmployee(certificateRows ?? []);
    const debitByEmployee = groupByEmployee(debitRows ?? []);
    const overtimeByEmployee = groupByEmployee(overtimeRows ?? []);

    const rows = employeesInPeriod.map((employee: any) => {
      const id = employee.id;
      const expected = expectedByEmployee.get(id) ?? 0;
      let faltasDays = 0;
      let certificateMinutes = 0;
      let declarationMinutes = 0;
      let allowanceMinutes = 0;
      let debitMinutes = 0;
      let he60 = 0;
      let he60Night = 0;
      let he100 = 0;
      let he20 = 0;
      let interjornada = 0;

      for (const row of occurrenceByEmployee.get(String(id)) ?? []) {
        if (row.employee_id !== id) continue;
        const code = String(row.occurrence_types?.code ?? "").toLowerCase();
        const quantity = Number(row.quantity || 0);
        const unit = String(row.unit ?? "dias").toLowerCase();
        const minutes = unit.startsWith("dia")
          ? Math.round(quantity * dailyMinutesForEmployee(employee))
          : unit.startsWith("hor")
            ? Math.round(quantity * 60)
            : Math.round(quantity);

        // Folga descontada é somente informativa: não pode afetar faltas,
        // horas trabalhadas, abonos ou saldo. Folga abonada entra em abonos.
        if (code === "folga_descontada") {
          continue;
        } else if (code === "folga_abonada") {
          allowanceMinutes += minutes;
        } else if (["falta", "falta_justificada", "falta_injustificada"].includes(code)) {
          faltasDays += quantity;
        } else if (code === "declaracao_horas" || code === "declaracao") {
          declarationMinutes += minutes;
        } else if (code === "abono") {
          allowanceMinutes += minutes;
        }
      }

      for (const row of certificateByEmployee.get(String(id)) ?? []) {
        if (row.employee_id !== id) continue;
        const overlapStart = row.start_date > p.start_date ? row.start_date : p.start_date;
        const overlapEnd = row.end_date < p.end_date ? row.end_date : p.end_date;
        if (overlapStart > overlapEnd) continue;
        const calendarDays = Math.floor(
          (new Date(overlapEnd + "T00:00:00").getTime() - new Date(overlapStart + "T00:00:00").getTime()) / 86400000
        ) + 1;
        const days = Math.max(0, Math.min(Number(row.days || 0), calendarDays));
        certificateMinutes += Math.round(days * dailyMinutesForEmployee(employee));
      }

      for (const row of debitByEmployee.get(String(id)) ?? []) {
        if (row.employee_id === id) debitMinutes += Math.abs(Number(row.minutes || 0));
      }

      for (const row of overtimeByEmployee.get(String(id)) ?? []) {
        if (row.employee_id !== id) continue;
        const minutes = Math.abs(Number(row.minutes || 0));
        const type = String(row.launch_type ?? "").toUpperCase();
        if (type === "HE_60") he60 += minutes;
        else if (type === "HE_60_NOTURNO") he60Night += minutes;
        else if (type === "HE_100" || type === "HE_100_NOTURNO") he100 += minutes;
        else if (type === "ADICIONAL_NOTURNO") he20 += minutes;
        else if (type === "INTERJORNADA_50") interjornada += minutes;
      }

      // Abonos refletem as ocorrências folga_abonada/abono.
      // Atestados e declarações permanecem em colunas próprias.
      // Horas trabalhadas descontam faltas, atestados, declarações, abonos e débitos.
      const allowanceTotal = allowanceMinutes;
      const absenceMinutes = Math.round(faltasDays * dailyMinutesForEmployee(employee));
      const lostMinutes = absenceMinutes + certificateMinutes + declarationMinutes + allowanceTotal + debitMinutes;
      const worked = Math.max(0, expected - lostMinutes);

      return {
        id: id + "::manual",
        employee_id: id,
        company_id: employee.company_id ?? null,
        registration: employee.registration,
        employee_name: employee.full_name,
        department_name: employee.departments?.name ?? "",
        position_name: employee.positions?.name ?? "",
        expected_minutes: expected,
        worked_minutes: worked,
        absence_quantity: faltasDays,
        certificate_minutes: certificateMinutes,
        declaration_minutes: declarationMinutes,
        allowance_minutes: allowanceTotal,
        debit_minutes: debitMinutes,
        he_60_minutes: he60,
        he_60_night_minutes: he60Night,
        he_100_minutes: he100,
        he_20_minutes: he20,
        interjornada_minutes: interjornada,
      };
    });

    // Recalcula os campos derivados de cada funcionário a partir dos lançamentos atuais.
    const syncedRows = rows.map((row: any) => {
      const liveOvertime = overtimeByEmployee.get(String(row.employee_id)) ?? [];
      const liveDebits = debitByEmployee.get(String(row.employee_id)) ?? [];
      const he60 = liveOvertime.reduce((sum: number, item: any) => String(item.launch_type ?? "").toUpperCase() === "HE_60" ? sum + Math.abs(Number(item.minutes || 0)) : sum, 0);
      const he60Night = liveOvertime.reduce((sum: number, item: any) => String(item.launch_type ?? "").toUpperCase() === "HE_60_NOTURNO" ? sum + Math.abs(Number(item.minutes || 0)) : sum, 0);
      const he100 = liveOvertime.reduce((sum: number, item: any) => ["HE_100", "HE_100_NOTURNO"].includes(String(item.launch_type ?? "").toUpperCase()) ? sum + Math.abs(Number(item.minutes || 0)) : sum, 0);
      const he20 = liveOvertime.reduce((sum: number, item: any) => String(item.launch_type ?? "").toUpperCase() === "ADICIONAL_NOTURNO" ? sum + Math.abs(Number(item.minutes || 0)) : sum, 0);
      const interjornada = liveOvertime.reduce((sum: number, item: any) => String(item.launch_type ?? "").toUpperCase() === "INTERJORNADA_50" ? sum + Math.abs(Number(item.minutes || 0)) : sum, 0);
      const debit = liveDebits.reduce((sum: number, item: any) => sum + Math.abs(Number(item.minutes || 0)), 0);
      return {
        ...row,
        debit_minutes: debit,
        he_60_minutes: he60,
        he_60_night_minutes: he60Night,
        he_100_minutes: he100,
        he_20_minutes: he20,
        interjornada_minutes: interjornada,
        has_manual_override: false,
      };
    });

    // As competências atuais também precisam reaplicar a correção persistida.
    // O KPI já trata point_closing_overrides como o valor oficial e substitui
    // os lançamentos operacionais dessa pessoa/competência. Sem esta etapa, o
    // Fechamento gravava o ajuste, mas voltava a mostrar os dados operacionais
    // após atualizar a página. A BASE e as tabelas de origem não são alteradas.
    const rowsWithOverrides = syncedRows.map((row: any) => {
      const override = overrideByEmployee.get(String(row.employee_id));
      if (!override) return row;
      return {
        ...row,
        ...override,
        id: row.id,
        employee_id: row.employee_id,
        has_manual_override: true,
      };
    });

    setRowsSource("manual");
    setHistoricalRows(rowsWithOverrides);
    setLoadingRows(false);
  }

  function beginEdit(row: any) {
    setEditingRow({...row, expected: minutesToHHMM(row.expected_minutes), worked: minutesToHHMM(row.worked_minutes),
      absence_quantity: Number(row.absence_quantity || 0),
      certificate: minutesToHHMM(row.certificate_minutes), declaration: minutesToHHMM(row.declaration_minutes),
      allowance: minutesToHHMM(row.allowance_minutes), debit: minutesToHHMM(row.debit_minutes),
      he60: minutesToHHMM(row.he_60_minutes), he60night: minutesToHHMM(row.he_60_night_minutes),
      he100: minutesToHHMM(row.he_100_minutes), he20: minutesToHHMM(row.he_20_minutes),
      interjornada: minutesToHHMM(row.interjornada_minutes)});
  }

  async function saveHistoricalRow() {
    if (!canEditOfficialCorrections) {
      setError("Somente usuários com perfil Administrador ou RH podem alterar correções oficiais do fechamento de ponto.");
      return;
    }
    if (!editingRow || !selectedPeriod) return;
    if (!editingRow.employee_id) {
      setError(`Não foi possível salvar a correção de "${editingRow.employee_name}". O registro histórico não está vinculado a um funcionário cadastrado. Confira o nome e a matrícula no cadastro de Funcionários.`);
      return;
    }
    setRowSaving(true); setError("");

    const payload = {
      period_id: selectedPeriod.id,
      employee_id: editingRow.employee_id,
      expected_minutes: hhmmToMinutes(editingRow.expected),
      worked_minutes: hhmmToMinutes(editingRow.worked),
      absence_quantity: Number(editingRow.absence_quantity || 0),
      certificate_minutes: hhmmToMinutes(editingRow.certificate),
      declaration_minutes: hhmmToMinutes(editingRow.declaration),
      allowance_minutes: hhmmToMinutes(editingRow.allowance),
      debit_minutes: hhmmToMinutes(editingRow.debit),
      he_60_minutes: hhmmToMinutes(editingRow.he60),
      he_60_night_minutes: hhmmToMinutes(editingRow.he60night),
      he_100_minutes: hhmmToMinutes(editingRow.he100),
      he_20_minutes: hhmmToMinutes(editingRow.he20),
      interjornada_minutes: hhmmToMinutes(editingRow.interjornada),
    };

    const { data, error } = await (supabase as any)
      .from("point_closing_overrides")
      .upsert(payload, { onConflict: "employee_id,period_id" })
      .select("period_id,employee_id,expected_minutes,worked_minutes,absence_quantity,certificate_minutes,declaration_minutes,allowance_minutes,debit_minutes,he_60_minutes,he_60_night_minutes,he_100_minutes,he_20_minutes,interjornada_minutes")
      .single();

    if (error) {
      setError("Não foi possível salvar a correção da competência: " + error.message);
    } else {
      setHistoricalRows(rows => rows.map(row =>
        row.id === editingRow.id
          ? { ...row, ...data, has_manual_override: true }
          : row
      ));
      setEditingRow(null);
    }
    setRowSaving(false);
  }

  function openNew() {
    const range = defaultRange();
    setRangeMode("padrao");
    setStartDate(range.start);
    setEndDate(range.end);
    setWeeklyHoursInput(null);
    setError("");
    setModalOpen(true);
  }

  function chooseMode(mode: "padrao" | "personalizado") {
    setRangeMode(mode);
    if (mode === "padrao") {
      const range = defaultRange();
      setStartDate(range.start);
      setEndDate(range.end);
    }
  }

  async function createCompetence() {
    if (!startDate || !endDate) {
      setError("Informe a data inicial e a data final.");
      return;
    }
    if (startDate > endDate) {
      setError("A data inicial não pode ser maior que a data final.");
      return;
    }

    if (spansScheduleTransition(startDate, endDate)) {
      setError("Separe o fechamento em duas competências, com corte em 16/12/2026.");
      return;
    }
    if (!Number.isInteger(weeklyMinutes) || weeklyMinutes < 1 || weeklyMinutes > 3600) {
      setError("Informe uma carga semanal maior que zero e de até 60 horas.");
      return;
    }
    if (periods.some(period => startDate <= period.end_date && endDate >= period.start_date)) {
      setError("Já existe uma competência que abrange parte do intervalo informado.");
      return;
    }

    setSaving(true);
    setError("");

    const end = new Date(`${endDate}T12:00:00`);
    const payload = {
      reference_year: end.getFullYear(),
      reference_month: end.getMonth() + 1,
      start_date: startDate,
      end_date: endDate,
      weekly_minutes: weeklyMinutes,
      status: "aberto" as const,
    };

    const { error } = await supabase.from("time_periods").insert(payload);
    if (error) {
      const missingWeeklyMinutes = error.code === "PGRST204" || error.code === "42703";
      setError(missingWeeklyMinutes
        ? "A atualização de jornada por competência ainda precisa ser aplicada no banco de dados."
        : error.code === "23505" ? "Esse período de fechamento já está cadastrado." : error.message);
    } else {
      setModalOpen(false);
      await load();
    }
    setSaving(false);
  }

  async function toggleCompetence(id: string, status: Period["status"]) {
    setSaving(true);
    setError("");
    const nextStatus: Period["status"] = status === "fechado" ? "aberto" : "fechado";
    const payload = nextStatus === "fechado"
      ? { status: nextStatus, closed_at: new Date().toISOString() }
      : { status: nextStatus, closed_at: null };
    const { error } = await supabase.from("time_periods").update(payload).eq("id", id);
    if (error) setError("Não foi possível alterar o status do fechamento: " + error.message);
    else await load();
    setSaving(false);
  }

  async function deleteCompetence(id: string) {
    setSaving(true);
    setError("");
    const { error } = await supabase.from("time_periods").delete().eq("id", id);
    if (error) setError("Não foi possível excluir esta competência: " + error.message);
    else { setConfirmDelete(null); await load(); }
    setSaving(false);
  }

  const visibleHistoricalRows = historicalRows.filter((row: any) => !companyFilter || row.company_id === companyFilter);

  return (
    <div className="dp-screen min-h-screen bg-background">
      <header className="dp-screen-topbar border-b bg-card/80 px-4 py-4 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between">
          <a href="/" className="flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" /> Voltar</a>
          <ScreenBrand name="Fechamento de Ponto" />
        </div>
      </header>

      <main className="mx-auto w-full max-w-none px-4 py-7">
        <div className="relative isolate mb-6 overflow-hidden rounded-2xl bg-gradient-to-r from-[#102b35] via-[#123c40] to-[#075c50] px-5 py-6 text-white shadow-lg sm:px-7 sm:py-7 flex flex-col justify-between gap-4 md:flex-row md:items-end [&_p]:!text-white/75 [&_h1]:!text-white">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Operação</p>
            <h1 className="mt-1 text-3xl font-bold">Fechamento de Ponto</h1>
          </div>
          <button data-role-sensitive disabled={saving} onClick={openNew} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50"><Plus className="h-4 w-4" /> Nova competência</button>
        </div>

        {error && !modalOpen && <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}

        {selectedPeriod ? (
          <div className="mt-6">
            <Card className="p-5">
              <button type="button" onClick={() => setSelectedPeriod(null)} className="mb-2 inline-flex items-center gap-2 text-xs text-muted-foreground"><ArrowLeft className="h-3.5 w-3.5" /> Voltar para competências</button>
              <h2 className="text-xl font-bold">{periodName(selectedPeriod)}</h2>
              {selectedPeriod.weekly_minutes != null && <p className="mt-1 text-sm text-muted-foreground">{selectedPeriod.weekly_minutes / 60} h semanais · divisor {overtimeDivisorForPeriod(selectedPeriod)}</p>}
              <div className="mt-4 max-w-sm"><label className="grid gap-1.5 text-sm font-medium"><span>Empresa</span><CompanyFilter value={companyFilter} onChange={setCompanyFilter} /></label></div>
              <p className="mt-1 text-xs text-muted-foreground">
                {rowsSource === "historical"
                  ? "Dados importados da BASE. Ajustes feitos aqui ficam salvos como correção oficial da competência e também alimentam o Banco de Horas e os KPIs."
                  : "Visão consolidada da competência. Ajustes feitos aqui ficam salvos como correção oficial e também alimentam o Banco de Horas e os KPIs."}
              </p>
            </Card>
            <Card className="mt-4 overflow-hidden">
              {loadingRows ? <div className="p-8 text-center text-muted-foreground">Carregando fechamento...</div> :
              visibleHistoricalRows.length === 0 ? <div className="p-8 text-center text-muted-foreground">Nenhum lançamento encontrado para esta empresa na competência.</div> :
              <div className="max-h-[calc(100vh-260px)] overflow-auto"><table className="min-w-[1650px] w-full table-auto text-xs leading-tight"><colgroup><col className="w-[270px] min-w-[270px]" /><col span={13} className="min-w-[96px]" /></colgroup>
                <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur"><tr>{["Funcionário","Previstas","Trabalhadas","Faltas","Atestados","Declaração","Abonos","Débito","HE 60%","HE 60%+20%","HE 100%","HE 20%","Interjornada","Ação"].map(h => <th key={h} className={`px-2 py-2.5 text-left font-semibold whitespace-normal ${h === "Funcionário" ? "sticky left-0 z-20 min-w-[270px] w-[270px] bg-muted" : "min-w-[96px]"}`}>{h}</th>)}</tr></thead>
                <tbody className="divide-y">{visibleHistoricalRows.map(row => editingRow?.id === row.id ? (
                  <tr key={row.id} className="bg-primary/5">
                    <td className="sticky left-0 z-[5] min-w-[250px] w-[250px] bg-background px-3 py-2 font-medium whitespace-normal break-words">{row.employee_name}</td>
                    {[["expected","Previstas"],["worked","Trabalhadas"],["absence_quantity","Faltas"],["certificate","Atestados"],["declaration","Declaração"],["allowance","Abonos"],["debit","Débito"],["he60","HE 60%"],["he60night","HE 60%+20%"],["he100","HE 100%"],["he20","HE 20%"],["interjornada","Interjornada"]].map(([key,label]) => <td key={String(key)} className="px-2 py-2"><input aria-label={String(label)} type={String(key) === "absence_quantity" ? "number" : "text"} min={String(key) === "absence_quantity" ? "0" : undefined} step={String(key) === "absence_quantity" ? "0.01" : undefined} value={editingRow[String(key)] ?? ""} onChange={e => setEditingRow((v: any) => ({...v,[String(key)]: String(key) === "absence_quantity" ? e.target.value : e.target.value}))} className="w-[84px] max-w-full rounded-md border bg-background px-1.5 py-1 text-center font-mono text-[11px]" placeholder={String(key) === "absence_quantity" ? "0" : "00:00"} /></td>)}
                    <td className="px-3 py-2"><div className="flex gap-1.5"><button data-role-sensitive disabled={rowSaving} onClick={() => void saveHistoricalRow()} className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-[11px] text-primary-foreground"><Save className="h-3.5 w-3.5" /> Salvar</button><button disabled={rowSaving} onClick={() => setEditingRow(null)} className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px]"><X className="h-3.5 w-3.5" /> Cancelar</button></div></td>
                  </tr>
                ) : (
                  <tr key={row.id} className="hover:bg-muted/30 [&:hover>td:first-child]:bg-muted/30">
                    <td className="sticky left-0 z-[5] min-w-[250px] w-[250px] bg-background px-3 py-2 font-medium whitespace-normal break-words">{row.employee_name}</td>
                    {[row.expected_minutes,row.worked_minutes].map((v,i) => <td key={i} className="px-2 py-2 font-mono whitespace-nowrap">{minutesToHHMM(v)}</td>)}
                    <td className="px-2 py-2 font-mono whitespace-nowrap">{Number(row.absence_quantity || 0)}</td>
                    {[row.certificate_minutes,row.declaration_minutes,row.allowance_minutes,row.debit_minutes,row.he_60_minutes,row.he_60_night_minutes,row.he_100_minutes,row.he_20_minutes,row.interjornada_minutes].map((v,i) => <td key={i} className="whitespace-nowrap px-3 py-2 font-mono">{minutesToHHMM(v)}</td>)}
                    <td className="px-2 py-2"><div className="flex items-center gap-1.5">{canEditOfficialCorrections && <button data-role-sensitive onClick={() => beginEdit(row)} className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px"><Pencil className="h-3.5 w-3.5" /> Editar</button>}{row.has_manual_override && <span className="text-[11px] font-medium text-primary">Ajustado</span>}</div></td>
                  </tr>
                ))}</tbody>
              </table></div>}
            </Card>
          </div>
        ) : (
        <div className="mt-6 space-y-3">
          {loading ? <Card className="p-8 text-center text-muted-foreground">Carregando competências...</Card> :
          periods.length === 0 ? <Card className="p-8 text-center text-muted-foreground">Nenhum fechamento cadastrado.</Card> :
          periods.map(p => (
            <Card key={p.id} className="p-5"><div className="flex flex-col gap-5 lg:flex-row lg:items-center"><div className="flex-1">
              <h2 className="font-display font-bold">{periodName(p)}</h2><p className="mt-1 text-xs text-muted-foreground">Referência {String(p.reference_month).padStart(2, "0")}/{p.reference_year}{p.weekly_minutes != null && ` · ${p.weekly_minutes / 60} h semanais · divisor ${overtimeDivisorForPeriod(p)}`}</p>
            </div><div className="flex flex-wrap items-center gap-3">
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${p.status === "fechado" ? "bg-primary/10 text-primary" : "bg-amber-500/10 text-amber-700"}`}>{p.status === "fechado" ? <LockKeyhole className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}{p.status}</span>
              <button disabled={saving} onClick={() => void openPeriod(p)} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground"><CalendarDays className="h-3.5 w-3.5" /> Abrir competência</button>
              <button data-role-sensitive disabled={saving} onClick={() => void toggleCompetence(p.id, p.status)} className="rounded-lg border px-3 py-2 text-xs font-medium">{p.status === "fechado" ? "Reabrir competência" : "Fechar competência"}</button>
              {confirmDelete !== p.id ? <button data-role-sensitive disabled={saving} onClick={() => setConfirmDelete(p.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/30 px-3 py-2 text-xs font-medium text-destructive"><Trash2 className="h-3.5 w-3.5" /> Excluir competência</button> :
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-2"><span className="text-xs text-destructive">Excluir este fechamento?</span><button data-role-sensitive disabled={saving} onClick={() => void deleteCompetence(p.id)} className="rounded-md bg-destructive px-3 py-1.5 text-xs font-medium text-destructive-foreground">Excluir</button><button disabled={saving} onClick={() => setConfirmDelete(null)} className="rounded-md border px-3 py-1.5 text-xs">Cancelar</button></div>}
            </div></div></Card>
          ))}
        </div>
        )}
      </main>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-xl p-6">
            <div className="flex items-start justify-between gap-4">
              <div><h2 className="text-xl font-bold">Nova competência</h2><p className="mt-1 text-sm text-muted-foreground">Escolha o intervalo que será considerado nesta competência.</p></div>
              <button onClick={() => setModalOpen(false)} className="text-sm text-muted-foreground">Fechar</button>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <button type="button" onClick={() => chooseMode("padrao")} className={`rounded-xl border p-4 text-left ${rangeMode === "padrao" ? "border-primary bg-primary/5" : ""}`}>
                <p className="font-semibold">Padrão</p><p className="mt-1 text-xs text-muted-foreground">Usa o calendário de fechamento, incluindo as datas da transição.</p>
              </button>
              <button type="button" onClick={() => chooseMode("personalizado")} className={`rounded-xl border p-4 text-left ${rangeMode === "personalizado" ? "border-primary bg-primary/5" : ""}`}>
                <p className="font-semibold">Personalizado</p><p className="mt-1 text-xs text-muted-foreground">Escolha qualquer data inicial e final.</p>
              </button>
            </div>

            <div className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-medium">Data inicial<input type="date" value={startDate} onChange={e => { setStartDate(e.target.value); setRangeMode("personalizado"); }} className="rounded-lg border bg-background px-3 py-2.5 font-normal" /></label>
              <label className="grid gap-1.5 text-sm font-medium">Data final<input type="date" value={endDate} onChange={e => { setEndDate(e.target.value); setRangeMode("personalizado"); }} className="rounded-lg border bg-background px-3 py-2.5 font-normal" /></label>
            </div>

            <label className="mt-5 grid gap-1.5 text-sm font-medium">
              Horas semanais
              <input type="number" min={1 / 60} max="60" step="any" list="weekly-hours-options"
                value={weeklyHours} onChange={event => setWeeklyHoursInput(event.target.value)}
                className="rounded-lg border bg-background px-3 py-2.5 font-normal [-moz-appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
              <datalist id="weekly-hours-options">
                <option value="44" />
                <option value="42" />
              </datalist>
            </label>
            {weeklyMinutes > 0 && weeklyMinutes <= 3600 && (
              <p className="mt-2 text-sm text-muted-foreground">
                Jornada diária {minutesToHHMM(dailyMinutesForPeriod({ weekly_minutes: weeklyMinutes }))} · divisor {overtimeDivisorForPeriod({ weekly_minutes: weeklyMinutes }).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}
              </p>
            )}
            {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}

            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setModalOpen(false)} className="rounded-lg border px-4 py-2.5 text-sm">Cancelar</button>
              <button data-role-sensitive disabled={saving} onClick={() => void createCompetence()} className="rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50">Criar fechamento</button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
