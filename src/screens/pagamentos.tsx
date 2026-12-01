import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BadgeCheck, CalendarDays, ChevronLeft, ChevronRight, CircleDollarSign, Clock3, RotateCcw, ShieldCheck, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { ScreenShell } from "@/components/screen-shell";
import { supabase } from "@/integrations/supabase/client";
import { CompanyFilter } from "@/components/company-filter";
import { calculateDsr } from "@/lib/dsr";
import { overtimeDivisorForPeriod, todayInSaoPaulo } from "@/lib/period-schedule";
import { balancesByEmployee, fetchLaunches, minutesToHours, type PeriodBalance } from "@/lib/dp-model";

type Period = { id: string; reference_year: number; reference_month: number; start_date: string; end_date: string; status: string; weekly_minutes?: number | null };
type Employee = { id: string; full_name: string; company_id?: string | null; salary: number | null; work_schedule_id: string | null; status: string; hire_date: string | null; termination_date: string | null; work_schedules?: { weekly_minutes: number | null } | null };
type PaymentRow = { id: string; employee_id: string; period_id: string | null; entry_date: string; minutes: number; justification: string | null; created_at?: string };
type Detail = { key: string; label: string; minutes: number; multiplier: number };

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dateBR = (value?: string | null) => value ? value.slice(0, 10).split("-").reverse().join("/") : "—";
const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const hhmm = (value: number) => minutesToHours(Math.abs(Math.round(value)));
const isReversed = (row: PaymentRow) => String(row.justification ?? "").startsWith("[ESTORNADO]");

function periodLabel(p: Period) {
  return `${dateBR(p.start_date)} a ${dateBR(p.end_date)}`;
}

export function Payments() {
  const [periods, setPeriods] = useState<Period[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [periodId, setPeriodId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const [employeeStatusFilter, setEmployeeStatusFilter] = useState("ativos");
  const [details, setDetails] = useState<Detail[]>([]);
  const [holidayDates, setHolidayDates] = useState<ReadonlySet<string> | null>(null);
  const [loadedDetailsKey, setLoadedDetailsKey] = useState<string | null>(null);
  const detailRequest = useRef(0);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [balances, setBalances] = useState<PeriodBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmPayment, setConfirmPayment] = useState(false);
  const [confirmReversal, setConfirmReversal] = useState<PaymentRow | null>(null);
  const [historyVisible, setHistoryVisible] = useState(true);

  const allCompetencies = periodId === "todos";
  const period = periods.find(p => p.id === periodId) ?? (allCompetencies ? periods.find(p => p.start_date <= todayInSaoPaulo()) ?? periods[0] ?? null : null);
  const employee = employees.find(e => e.id === employeeId) ?? null;
  const activePayment = payments.find(p => p.employee_id === employeeId && p.period_id === period?.id && !isReversed(p));
  // O total de horas do pagamento deve refletir o saldo mensal distribuído entre as categorias.
  // O adicional noturno compõe as horas pagáveis quando ele é a categoria usada para abater o saldo.
  const totalMinutes = details.reduce((sum, item) => sum + item.minutes, 0);
  const employeeWeeklyMinutes = employee?.work_schedules?.weekly_minutes;
  const applicableDivisors = allCompetencies ? new Set(balances
    .filter(balance => balance.monthBalance !== 0 || Object.values(balance.composition).some(Boolean))
    .map(balance => overtimeDivisorForPeriod(balance.period, employeeWeeklyMinutes))) : new Set<number>();
  const mixedDivisors = applicableDivisors.size > 1;
  const divisor = applicableDivisors.values().next().value ?? overtimeDivisorForPeriod(period, employeeWeeklyMinutes);
  const hourlyRate = Number((Number(employee?.salary || 0) / divisor).toFixed(4));
  const detailKey = `${periodId}:${employeeId}`;
  const detailsReady = loadedDetailsKey === detailKey && !loadingDetails;
  const latestDetailKey = useRef(detailKey);
  useEffect(() => { latestDetailKey.current = detailKey; }, [detailKey]);
  const subtotalCents = Math.round(details.reduce((sum, item) => sum + (item.minutes / 60) * hourlyRate * item.multiplier, 0) * 100);
  const totalValue = subtotalCents / 100;
  const dsr = period && !allCompetencies && holidayDates && detailsReady
    ? calculateDsr(subtotalCents, period.start_date, period.end_date, holidayDates)
    : null;
  const paymentValue = (subtotalCents + (dsr?.amountCents ?? 0)) / 100;
  const messageDsr = allCompetencies
    ? "Selecione uma competência específica para calcular o DSR."
    : !holidayDates ? "DSR indisponível enquanto o calendário de feriados não for carregado."
    : "DSR indisponível para o período da competência.";
  const balanceForPeriod = balances.find(b => b.period.id === period?.id);
  const hasPositiveGeneralBalance = balances.length > 0 && Number(balances[balances.length - 1]!.accumulated ?? 0) > 0;

  const loadBase = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [periodResult, employeeResult] = await Promise.all([
        supabase.from("time_periods").select("*").order("start_date", { ascending: false }),
        (supabase as any).from("employees").select("id,full_name,company_id,salary,work_schedule_id,status,hire_date,termination_date,work_schedules(weekly_minutes)").order("full_name"),
      ]);
      if (periodResult.error) throw new Error(periodResult.error.message);
      if (employeeResult.error) throw new Error(employeeResult.error.message);
      const nextPeriods = (periodResult.data ?? []) as Period[];
      const nextEmployees = (employeeResult.data ?? []) as unknown as Employee[];
      setPeriods(nextPeriods);
      setEmployees(nextEmployees);
      if (!periodId && nextPeriods[0]) setPeriodId((nextPeriods.find(p => p.start_date <= todayInSaoPaulo()) ?? nextPeriods[0]).id);
      if (!employeeId) {
        const active = nextEmployees.find(e => e.status?.trim().toLowerCase() === "ativo");
        if (active) setEmployeeId(active.id);
        else if (nextEmployees[0]) setEmployeeId(nextEmployees[0].id);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [periodId, employeeId]);

  useEffect(() => { void loadBase(); }, [loadBase]);

  useEffect(() => {
    let active = true;
    void supabase.from("holidays").select("holiday_date").eq("is_demo", false).then(({ data, error }) => {
      if (active && !error) setHolidayDates(new Set((data ?? []).map(row => row.holiday_date)));
    });
    return () => { active = false; };
  }, []);

  const loadDetails = useCallback(async () => {
    if (latestDetailKey.current !== detailKey) return;
    const request = ++detailRequest.current;
    setLoadedDetailsKey(null);
    setConfirmPayment(false);
    if (!period || !employeeId) {
      setDetails([]);
      setPayments([]);
      setBalances([]);
      setLoadingDetails(false);
      return;
    }
    setLoadingDetails(true);
    setError("");
    try {
      const [historicalResult, overrideResult, paymentResult, balanceResult, launchResult] = await Promise.all([
        supabase.from("historical_kpi_data").select("employee_id,period_id,he_60_minutes,he_60_night_minutes,he_100_minutes,he_20_minutes").eq("employee_id", employeeId).eq("period_id", period.id).maybeSingle(),
        (supabase as any).from("point_closing_overrides").select("employee_id,period_id,he_60_minutes,he_60_night_minutes,he_100_minutes,he_20_minutes").eq("employee_id", employeeId).eq("period_id", period.id).maybeSingle(),
        (allCompetencies
          ? supabase.from("bank_hours").select("id,employee_id,period_id,entry_date,minutes,justification,created_at").eq("kind", "pagamento_he")
          : supabase.from("bank_hours").select("id,employee_id,period_id,entry_date,minutes,justification,created_at").eq("period_id", period.id).eq("kind", "pagamento_he")
        ).order("created_at", { ascending: false }),
        balancesByEmployee(employeeId),
        fetchLaunches({ employeeId, start: period.start_date, end: period.end_date }),
      ]);
      if (request !== detailRequest.current) return;
      if (historicalResult.error) throw new Error(historicalResult.error.message);
      if (overrideResult.error && !String(overrideResult.error.message ?? "").toLowerCase().includes("point_closing_overrides")) throw new Error(overrideResult.error.message);
      if (paymentResult.error) throw new Error(paymentResult.error.message);

      setLoadedDetailsKey(detailKey);
      const historical = historicalResult.data as any;
      const override = overrideResult.data as any;
      const source = override ?? historical;
      const credits = launchResult.credits.filter(row => row.reference_date >= period.start_date && row.reference_date <= period.end_date);
      const sumType = (type: string) => credits.filter(row => row.launch_type === type).reduce((sum, row) => sum + Math.abs(Number(row.minutes) || 0), 0);
      const hasHistorical = Boolean(source);
      const periodBalance = balanceResult.find(b => b.period.id === period.id);
      // A tela de pagamentos só calcula quando o saldo geral acumulado do funcionário é positivo.
      // O último saldo acumulado considera todas as competências, ajustes e pagamentos já registrados.
      const generalBalance = balanceResult.length ? Number(balanceResult[balanceResult.length - 1]!.accumulated ?? 0) : 0;
      if (generalBalance <= 0) {
        setDetails([]);
        setPayments((paymentResult.data ?? []) as PaymentRow[]);
        setBalances(balanceResult);
        return;
      }
      const composition = periodBalance?.composition;
      const aggregateComposition = allCompetencies ? balanceResult.reduce((total, row) => ({
        HE_60: total.HE_60 + Number(row.composition.HE_60 || 0),
        HE_60_NOTURNO: total.HE_60_NOTURNO + Number(row.composition.HE_60_NOTURNO || 0),
        HE_100: total.HE_100 + Number(row.composition.HE_100 || 0),
        ADICIONAL_NOTURNO: total.ADICIONAL_NOTURNO + Number(row.composition.ADICIONAL_NOTURNO || 0),
      }), { HE_60: 0, HE_60_NOTURNO: 0, HE_100: 0, ADICIONAL_NOTURNO: 0 }) : null;
      const nightMinutes = Math.max(0, allCompetencies
        ? Number(aggregateComposition?.ADICIONAL_NOTURNO || 0)
        : hasHistorical ? Number(source.he_20_minutes || 0)
        : (composition?.ADICIONAL_NOTURNO ?? sumType("ADICIONAL_NOTURNO")));
      const gross60 = Math.max(0, allCompetencies
        ? Number(aggregateComposition?.HE_60 || 0)
        : hasHistorical ? Number(source.he_60_minutes || 0) : (composition?.HE_60 ?? sumType("HE_60")));
      const gross60Night = Math.max(0, allCompetencies
        ? Number(aggregateComposition?.HE_60_NOTURNO || 0)
        : hasHistorical ? Number(source.he_60_night_minutes || 0) : (composition?.HE_60_NOTURNO ?? sumType("HE_60_NOTURNO")));
      const gross100 = Math.max(0, allCompetencies
        ? Number(aggregateComposition?.HE_100 || 0)
        : hasHistorical ? Number(source.he_100_minutes || 0) : (composition?.HE_100 ?? sumType("HE_100")));
      const targetPayable = Math.max(0, Number(allCompetencies
        ? balanceResult[balanceResult.length - 1]?.accumulated ?? 0
        : periodBalance?.monthBalance ?? 0));
      // Regra da tela: HE 60% parte do saldo mensal. Se houver HE 60% + 20%,
      // desconta essa categoria; caso contrário, desconta o adicional noturno de 20%.
      // HE 100% também fica separado, para não misturar categorias nem duplicar horas.
      const has60Night = gross60Night > 0;
      const payable60Night = has60Night ? Math.min(gross60Night, targetPayable) : 0;
      const payable100 = Math.min(gross100, Math.max(0, targetPayable - payable60Night - (has60Night ? 0 : Math.min(nightMinutes, targetPayable))));
      const payableNight = has60Night ? 0 : Math.min(nightMinutes, Math.max(0, targetPayable - payable100));
      const payable60 = Math.max(0, targetPayable - payable60Night - payable100 - payableNight);
      const nextDetails: Detail[] = [
        { key: "he60", label: "Hora extra 60%", minutes: payable60, multiplier: 1.6 },
        { key: "he60night", label: "Hora extra 60% + 20% noturno", minutes: payable60Night, multiplier: 1.92 },
        { key: "he100", label: "Hora extra 100%", minutes: payable100, multiplier: 2 },
        { key: "night", label: "Adicional noturno 20%", minutes: payableNight, multiplier: 0.2 },
      ];
      setDetails(nextDetails);
      setPayments((paymentResult.data ?? []) as PaymentRow[]);
      setBalances(balanceResult);
    } catch (e) {
      if (request === detailRequest.current) {
        setLoadedDetailsKey(null);
        setError((e as Error).message);
        setDetails([]);
      }
    } finally {
      if (request === detailRequest.current) setLoadingDetails(false);
    }
  }, [period, employeeId, allCompetencies, detailKey]);

  useEffect(() => { void loadDetails(); }, [loadDetails]);

  async function confirmPay() {
    if (!period || !employee || !detailsReady || mixedDivisors || totalMinutes <= 0 || (!allCompetencies && !dsr)) return;
    if (activePayment) {
      setError("Já existe um pagamento ativo para este funcionário nesta competência. Estorne-o antes de registrar outro.");
      setConfirmPayment(false);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const { data: session } = await supabase.auth.getSession();
      const date = todayLocal();
      const breakdown = details.filter(d => d.minutes > 0).map(d => `${d.label}: ${hhmm(d.minutes)} × ${money(hourlyRate)}/h × fator ${d.multiplier.toLocaleString("pt-BR")} = ${money((d.minutes / 60) * hourlyRate * d.multiplier)}`).join(" | ");
      const dsrBreakdown = dsr ? ` | Base DSR: ${money(totalValue)} | DSR: ${money(dsr.amountCents / 100)} (${dsr.workingDays} dias úteis, ${dsr.restDays} dias de repouso)` : "";
      const result = await supabase.from("bank_hours").insert({
        employee_id: employee.id,
        period_id: period.id,
        entry_date: date,
        kind: "pagamento_he",
        minutes: totalMinutes,
        adjustment_direction: "debito",
        justification: `Pagamento HE DP SUCCESS | ${periodLabel(period)} | Total: ${hhmm(totalMinutes)} | Valor: ${money(paymentValue)}${dsrBreakdown} | ${breakdown}`,
        created_by: session.session?.user.id ?? null,
      });
      if (result.error) throw new Error(result.error.message);
      toast.success("Pagamento registrado e horas descontadas do saldo geral.");
      setConfirmPayment(false);
      await loadDetails();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function reversePayment(payment: PaymentRow) {
    if (isReversed(payment) || !period) return;
    setSaving(true);
    setError("");
    try {
      const { data: session } = await supabase.auth.getSession();
      const paymentMinutes = Math.abs(Number(payment.minutes) || 0);
      const reversalDate = todayLocal();
      const marker = `[ESTORNO DO PAGAMENTO ${payment.id}]`;
      const creditResult = await supabase.from("bank_hours").insert({
        employee_id: payment.employee_id,
        period_id: payment.period_id,
        entry_date: reversalDate,
        kind: "ajuste",
        minutes: paymentMinutes,
        adjustment_direction: "credito",
        justification: `${marker} Devolução de ${hhmm(paymentMinutes)} ao saldo geral.`,
        created_by: session.session?.user.id ?? null,
      });
      if (creditResult.error) throw new Error(`Não foi possível devolver as horas ao saldo: ${creditResult.error.message}`);
      const updateResult = await supabase.from("bank_hours").update({
        justification: `[ESTORNADO] ${payment.justification ?? "Pagamento de horas extras"}`,
      }).eq("id", payment.id).eq("kind", "pagamento_he");
      if (updateResult.error) {
        setError("As horas foram devolvidas ao saldo, mas não foi possível marcar o pagamento como estornado. Entre em contato com o suporte antes de repetir a operação.");
        return;
      }
      toast.success("Pagamento estornado. As horas foram devolvidas ao saldo e o histórico foi preservado.");
      setConfirmReversal(null);
      await loadDetails();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const companyEmployeeIds = useMemo(() => new Set(employees.filter(e => !companyFilter || e.company_id === companyFilter).map(e => e.id)), [employees, companyFilter]);
  const visibleEmployees = useMemo(() => employees.filter(e => companyEmployeeIds.has(e.id) && (employeeStatusFilter === "todos" || (employeeStatusFilter === "ativos" ? e.status?.trim().toLowerCase() === "ativo" : e.status?.trim().toLowerCase() === "inativo"))), [employees, companyEmployeeIds, employeeStatusFilter]);
  const selectableEmployees = useMemo(() => visibleEmployees.filter(e => allCompetencies || (!period || !e.hire_date || e.hire_date <= period.end_date) && (!period || !e.termination_date || e.termination_date >= period.start_date)), [visibleEmployees, allCompetencies, period]);
  const selectedEmployeeIndex = selectableEmployees.findIndex(e => e.id === employeeId);
  const navigateEmployee = (direction: -1 | 1) => {
    if (!selectableEmployees.length) return;
    const currentIndex = selectedEmployeeIndex < 0 ? 0 : selectedEmployeeIndex;
    const nextIndex = (currentIndex + direction + selectableEmployees.length) % selectableEmployees.length;
    setEmployeeId(selectableEmployees[nextIndex]!.id);
  };
  const history = useMemo(() => payments.filter(p => (allCompetencies || p.period_id === period?.id) && companyEmployeeIds.has(p.employee_id)), [payments, allCompetencies, period?.id, companyEmployeeIds]);

  return (
    <ScreenShell section="Fechamento de Ponto" title="Pagamentos" name="Pagamentos" subtitle="Calcule o valor das horas extras, registre o pagamento e desconte somente o total de horas do saldo geral." error={error}>
      <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(300px,0.72fr)]">
        <Card className="p-5 sm:p-6">
          <div className="mb-5 flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><CalendarDays className="h-5 w-5" /></div>
            <div><h2 className="font-display text-base font-semibold">Dados do pagamento</h2><p className="mt-1 text-sm text-muted-foreground">Selecione uma competência ou todas para consultar o saldo acumulado disponível para pagamento.</p></div>
          </div>
          <div className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
            <label className="grid gap-1.5 text-sm font-medium">Empresa
              <CompanyFilter value={companyFilter} onChange={value => { setCompanyFilter(value); const first = employees.find(e => (!value || e.company_id === value) && (employeeStatusFilter === "todos" || (employeeStatusFilter === "ativos" ? e.status?.trim().toLowerCase() === "ativo" : e.status?.trim().toLowerCase() === "inativo")) && (allCompetencies || !period || !e.hire_date || e.hire_date <= period.end_date) && (allCompetencies || !period || !e.termination_date || e.termination_date >= period.start_date)); setEmployeeId(first?.id ?? ""); }} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Situação
              <select className="dp-filter-control dp-filter-select" value={employeeStatusFilter} onChange={e => { const nextStatus = e.target.value; setEmployeeStatusFilter(nextStatus); const first = employees.find(person => (!companyFilter || person.company_id === companyFilter) && (nextStatus === "todos" || (nextStatus === "ativos" ? person.status?.trim().toLowerCase() === "ativo" : person.status?.trim().toLowerCase() === "inativo")) && (allCompetencies || !period || !person.hire_date || person.hire_date <= period.end_date) && (allCompetencies || !period || !person.termination_date || person.termination_date >= period.start_date)); setEmployeeId(first?.id ?? ""); }}><option value="ativos">Ativos</option><option value="inativos">Inativos</option><option value="todos">Todos</option></select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Competência
              <select className="dp-filter-control dp-filter-select" value={periodId || (periods[0]?.id ?? "todos")} onChange={e => { const nextPeriodId = e.target.value; setPeriodId(nextPeriodId); const nextPeriod = periods.find(item => item.id === nextPeriodId); const first = employees.find(person => (!companyFilter || person.company_id === companyFilter) && (employeeStatusFilter === "todos" || person.status?.trim().toLowerCase() === (employeeStatusFilter === "ativos" ? "ativo" : "inativo")) && (nextPeriodId === "todos" || !nextPeriod || !person.hire_date || person.hire_date <= nextPeriod.end_date) && (nextPeriodId === "todos" || !nextPeriod || !person.termination_date || person.termination_date >= nextPeriod.start_date)); setEmployeeId(first?.id ?? ""); }} disabled={loading}>
                <option value="todos">Todas as competências</option>
                {periods.map(p => <option key={p.id} value={p.id}>{periodLabel(p)}</option>)}
              </select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Funcionário
              <div className="flex min-w-0 items-center gap-3">
                <button type="button" aria-label="Funcionário anterior" title="Funcionário anterior" onClick={() => navigateEmployee(-1)} disabled={loading || selectableEmployees.length < 2 || selectedEmployeeIndex <= 0} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-background transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
                <select className="dp-filter-control dp-filter-select flex-1" value={employeeId} onChange={e => setEmployeeId(e.target.value)} disabled={loading}>
                  <option value="">Selecione o funcionário</option>
                  {selectableEmployees.map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                </select>
                <button type="button" aria-label="Próximo funcionário" title="Próximo funcionário" onClick={() => navigateEmployee(1)} disabled={loading || selectableEmployees.length < 2 || selectedEmployeeIndex < 0 || selectedEmployeeIndex >= selectableEmployees.length - 1} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-background transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
              </div>
            </label>
          </div>
          {employee && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 p-4">
            <div><p className="text-xs text-muted-foreground">Salário base cadastrado</p><p className="mt-1 text-lg font-semibold tabular-nums">{money(Number(employee.salary || 0))}</p></div>
            <div className="text-right"><p className="text-xs text-muted-foreground">Divisor da jornada</p><p className="mt-1 text-lg font-semibold tabular-nums">{mixedDivisors ? "Varia por competência" : `${divisor}h`}</p></div>
          </div>}
          <div className="mt-6 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">Composição das horas e valores</h3>
            <span className="text-xs text-muted-foreground">Valores estimados pelo salário cadastrado</span>
          </div>
          <div className="mt-3 overflow-hidden rounded-xl border">
            <div className="grid grid-cols-[minmax(0,1fr)_82px_112px] gap-2 bg-muted/50 px-3 py-3 text-xs font-semibold text-muted-foreground sm:grid-cols-[minmax(0,1fr)_100px_130px] sm:px-4"><span>Tipo de hora</span><span className="text-right">Horas</span><span className="text-right">Valor</span></div>
            {loadingDetails ? <div className="p-6 text-center text-sm text-muted-foreground">Carregando composição...</div> : !hasPositiveGeneralBalance ? <div className="p-6 text-center text-sm text-muted-foreground">O funcionário não tem saldo de horas disponível para pagamento.</div> : detailsReady && details.map(item => <div key={item.key} className="grid grid-cols-[minmax(0,1fr)_82px_112px] items-center gap-2 border-t px-3 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_100px_130px] sm:px-4"><span className="font-medium">{item.label}</span><span className="text-right font-mono tabular-nums">{hhmm(item.minutes)}</span><span className="text-right font-semibold tabular-nums">{mixedDivisors ? "—" : money((item.minutes / 60) * hourlyRate * item.multiplier)}</span></div>)}
            {detailsReady && hasPositiveGeneralBalance && <div className="grid grid-cols-[minmax(0,1fr)_82px_112px] items-center gap-2 border-t bg-muted/40 px-3 py-4 text-sm font-bold sm:grid-cols-[minmax(0,1fr)_100px_130px] sm:px-4"><span>Valor total de horas extras</span><span className="text-right font-mono tabular-nums">{hhmm(totalMinutes)}</span><span className="text-right tabular-nums">{mixedDivisors ? "—" : money(totalValue)}</span></div>}
          </div>
          {detailsReady && mixedDivisors && <p className="mt-4 text-sm text-muted-foreground">O saldo reúne competências com divisores diferentes. Selecione uma competência para calcular o valor e registrar o pagamento.</p>}
          {detailsReady && !mixedDivisors && employee && hasPositiveGeneralBalance && <div className="mt-4 rounded-lg border p-3 text-sm"><p className="font-semibold">Memória de cálculo</p><p className="mt-1 text-muted-foreground">Hora normal: {money(hourlyRate)} ({money(Number(employee.salary || 0))} ÷ {divisor}h). HE 60%: hora normal × 1,60. HE 60% + 20% noturno: hora normal × 1,60 × 1,20 = fator 1,92. Os valores são calculados com precisão decimal e exibidos em reais com duas casas decimais.</p><p className="mt-1 text-xs text-muted-foreground">A categoria noturna deve ser usada somente para horas elegíveis conforme a jornada e a convenção coletiva aplicável.</p></div>}
          {detailsReady && employee && hasPositiveGeneralBalance && (
            <section aria-labelledby="payment-dsr-title" className="mt-5 rounded-xl border border-primary/25 bg-primary/5 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2">
                <div>
                  <h3 id="payment-dsr-title" className="text-sm font-semibold">Cálculo do DSR</h3>
                  {!allCompetencies && period && <p className="mt-1 text-xs text-muted-foreground">Competência de {periodLabel(period)}</p>}
                </div>
                {dsr && <p className="text-xl font-bold tabular-nums">{money(dsr.amountCents / 100)}</p>}
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                {dsr ? `(${money(totalValue)} ÷ ${dsr.workingDays} dias úteis) × ${dsr.restDays} dias de repouso` : messageDsr}
              </p>
            </section>
          )}
          {employee && balances.length > 0 && balances[balances.length - 1]!.accumulated <= 0 && <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm"><p className="font-semibold">Pagamento indisponível</p><p className="mt-1 text-muted-foreground">O funcionário não tem saldo de horas disponível para pagamento.</p></div>}
          {employee && balanceForPeriod && balances.length > 0 && balances[balances.length - 1]!.accumulated > 0 && <div className="mt-4 flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm"><WalletCards className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><div><span className="font-semibold">Saldo do mês (líquido):</span> <span className="font-mono">{hhmm(balanceForPeriod.monthBalance)}</span><p className="mt-1 text-xs text-muted-foreground">{allCompetencies ? "Considera o saldo geral acumulado de todas as competências, já descontados os pagamentos registrados." : "O cálculo usa o saldo mensal como base de HE 60%, descontando a categoria especial aplicável sem duplicar horas."}</p></div></div>}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 text-primary" />O histórico será mantido; o saldo será debitado pelo total de horas.</div>
            <button data-role-sensitive type="button" onClick={() => setConfirmPayment(true)} disabled={!period || !employee || mixedDivisors || totalMinutes <= 0 || !detailsReady || (!allCompetencies && !dsr) || saving || Boolean(activePayment) || balances.length === 0 || balances[balances.length - 1]!.accumulated <= 0 || isConsultaOnly()} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"><CircleDollarSign className="h-4 w-4" />{activePayment ? "Pagamento já registrado" : "Confirmar pagamento"}</button>
          </div>
          {activePayment && <p className="mt-2 text-xs text-amber-700">Já existe um pagamento ativo para esta competência e funcionário. Para corrigir, utilize o estorno no histórico abaixo.</p>}
          {confirmPayment && detailsReady && !mixedDivisors && <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-4"><p className="font-semibold">Confirmar pagamento?</p><p className="mt-1 text-sm text-muted-foreground">Serão registrados {hhmm(totalMinutes)} e {money(paymentValue)} {dsr ? `(inclui ${money(dsr.amountCents / 100)} de DSR)` : "(valor das horas extras)"} para {employee?.full_name}. O saldo geral será debitado em {hhmm(totalMinutes)}; os cálculos históricos não serão recalculados.</p><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setConfirmPayment(false)} className="rounded-lg border px-3 py-2 text-sm">Cancelar</button><button data-role-sensitive type="button" onClick={() => void confirmPay()} disabled={saving} className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{saving ? "Registrando..." : "Sim, confirmar"}</button></div></div>}
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Clock3 className="h-5 w-5" /></div><div><h2 className="font-display font-semibold">Resumo</h2><p className="text-xs text-muted-foreground">{allCompetencies ? "Visão consolidada do saldo acumulado" : "Visão consolidada deste pagamento"}</p></div></div>
            <dl className="mt-5 grid grid-cols-2 gap-3">
              {[
                { label: "Total de horas", value: hhmm(totalMinutes) },
                { label: "Valor total de horas extras", value: mixedDivisors ? "—" : money(totalValue) },
                { label: "Valor do DSR", value: dsr ? money(dsr.amountCents / 100) : "—" },
                { label: "Valor total com DSR", value: dsr ? money(paymentValue) : "—" },
              ].map(({ label, value }) => (
                <div key={label} className="min-w-0 rounded-xl border p-3 sm:p-4">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-2 break-words text-lg font-bold tabular-nums sm:text-xl">
                    {detailsReady && hasPositiveGeneralBalance ? value : "—"}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">O sistema mantém o detalhamento por tipo de hora, mas lança apenas um débito equivalente ao total pago no Banco de Horas.</p>
          </Card>
          <Card className="p-5">
            <div className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-foreground"><BadgeCheck className="h-5 w-5" /></div><div><h2 className="font-display font-semibold">Histórico de pagamentos</h2><p className="text-xs text-muted-foreground">{allCompetencies ? "Todas as competências" : period ? periodLabel(period) : "Selecione uma competência"}</p></div></div><button type="button" onClick={() => setHistoryVisible(value => !value)} aria-expanded={historyVisible} className="shrink-0 rounded-lg border px-3 py-2 text-xs font-medium transition hover:bg-muted">{historyVisible ? "Ocultar registros" : "Mostrar registros"}</button></div>
            {historyVisible && <div className="mt-4 space-y-3">
              {!history.length ? <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Nenhum pagamento registrado {allCompetencies ? "nas competências selecionadas" : "nesta competência"}.</p> : history.map(payment => <div key={payment.id} className="rounded-xl border p-3">
                <div className="flex items-start justify-between gap-2"><div><p className="text-sm font-semibold">{employees.find(e => e.id === payment.employee_id)?.full_name ?? "Funcionário"}</p><p className="mt-1 text-xs text-muted-foreground">{dateBR(payment.entry_date)} · {hhmm(payment.minutes)}</p><p className="mt-1 text-sm font-semibold tabular-nums">{payment.justification?.match(/Valor: (R\$\s*[\d.,]+)/)?.[1] ?? "Valor não informado"}</p>{payment.justification?.match(/ \| DSR: (R\$\s*[\d.,]+)/)?.[1] && <p className="mt-1 text-xs text-muted-foreground">DSR incluído: {payment.justification.match(/ \| DSR: (R\$\s*[\d.,]+)/)?.[1]}</p>}</div><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${isReversed(payment) ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}>{isReversed(payment) ? "Estornado" : "Pago"}</span></div>
                {payment.employee_id === employeeId && !isReversed(payment) && <button data-role-sensitive type="button" onClick={() => setConfirmReversal(payment)} disabled={saving || isConsultaOnly()} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium text-destructive hover:bg-destructive/5 disabled:opacity-50"><RotateCcw className="h-3.5 w-3.5" />Estornar pagamento</button>}
              </div>)}
            </div>}
          </Card>
        </div>
      </div>
      {confirmReversal && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4"><div className="w-full max-w-md rounded-2xl border bg-background p-6 shadow-xl"><h2 className="font-display text-lg font-semibold">Estornar pagamento?</h2><p className="mt-2 text-sm text-muted-foreground">As {hhmm(confirmReversal.minutes)} serão devolvidas ao saldo geral. O registro original permanecerá no histórico como estornado.</p><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setConfirmReversal(null)} className="rounded-lg border px-3 py-2 text-sm">Cancelar</button><button data-role-sensitive type="button" onClick={() => void reversePayment(confirmReversal)} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-destructive px-3 py-2 text-sm font-semibold text-destructive-foreground disabled:opacity-50"><RotateCcw className="h-4 w-4" />{saving ? "Estornando..." : "Confirmar estorno"}</button></div></div></div>}
    </ScreenShell>
  );
}

function isConsultaOnly() {
  return typeof document !== "undefined" && document.body.classList.contains("role-consulta");
}
