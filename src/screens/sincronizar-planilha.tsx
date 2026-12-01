import { useEffect, useMemo, useRef, useState } from "react";
import { FileSpreadsheet, RefreshCw, Upload, CheckCircle2, AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ScreenShell, btnOutline, btnPrimary, inputCls } from "@/components/screen-shell";
import { supabase } from "@/integrations/supabase/client";
import { CREDIT_TYPES, fetchPeriods, minutesToHours, periodRangeLabel, type CreditType } from "@/lib/dp-model";

type Period = Awaited<ReturnType<typeof fetchPeriods>>[number];
type ExcelWorkbook = import("exceljs").Workbook;
type ExcelCell = import("exceljs").Cell;

type PreviewRow = {
  id: string;
  sheet: string;
  rowNumber: number;
  employeeName: string;
  employeeId: string | null;
  periodId: string | null;
  startDate: string;
  endDate: string;
  debit: number;
  he60: number;
  he60Night: number;
  he100: number;
  he100Night: number;
  night: number;
  interjornada: number;
  saldo: number;
  status: "ok" | "nao_encontrado" | "competencia_nao_encontrada" | "intervalo_fora_competencia";
  employeeStatus: string;
  message: string;
};

type Employee = { id: string; full_name: string; status?: string; termination_date?: string | null };

type SyncChange = {
  id: string;
  kind: "nova_linha" | "atualizacao";
  sheet: string;
  employeeName: string;
  periodLabel: string;
  details: string;
  employeeStatus: string;
};

const TEMPLATE_DB = "dp-success-planilha-sync";
const TEMPLATE_STORE = "template";

async function saveTemplateLocally(buffer: ArrayBuffer, name: string) {
  if (typeof indexedDB === "undefined
import { spansScheduleTransition } from "@/lib/period-schedule";") return;
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(TEMPLATE_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(TEMPLATE_STORE);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const tx = request.result.transaction(TEMPLATE_STORE, "readwrite");
      tx.objectStore(TEMPLATE_STORE).put({ buffer, name }, "current");
      tx.oncomplete = () => { request.result.close(); resolve(); };
      tx.onerror = () => { request.result.close(); reject(tx.error); };
    };
  });
}

async function loadTemplateLocally(): Promise<{ buffer: ArrayBuffer; name: string } | null> {
  if (typeof indexedDB === "undefined
import { spansScheduleTransition } from "@/lib/period-schedule";") return null;
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(TEMPLATE_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(TEMPLATE_STORE);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const tx = request.result.transaction(TEMPLATE_STORE, "readonly");
      const get = tx.objectStore(TEMPLATE_STORE).get("current");
      get.onsuccess = () => { request.result.close(); resolve(get.result ?? null); };
      get.onerror = () => { request.result.close(); reject(get.error); };
    };
  });
}


function normalizeName(value: unknown) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseIsoDate(value: string) {
  const m = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{2,4})$/);
  if (!m) return null;
  const [day, month, rawYear] = m.slice(1) as [string, string, string];
  const year = rawYear.length === 2 ? 2000 + Number(rawYear) : Number(rawYear);
  return `${year}-${month}-${day}`;
}

function parseRange(value: unknown) {
  const text = String(value ?? "").trim();
  const m = text.match(/(\d{2}\/\d{2}\/\d{2,4})\s*-\s*(\d{2}\/\d{2}\/\d{2,4})/);
  if (!m) return null;
  const [firstDate, secondDate] = m.slice(1) as [string, string];
  const startDate = parseIsoDate(firstDate);
  const endDate = parseIsoDate(secondDate);
  return startDate && endDate ? { startDate, endDate } : null;
}

function excelCellText(cell: ExcelCell) {
  const value: any = cell.value;
  if (value && typeof value === "object" && "result" in value) return excelValueText(value.result);
  return excelValueText(value);
}

function excelValueText(value: any): string {
  if (value && typeof value === "object" && Array.isArray(value.richText)) {
    return value.richText.map((part: any) => String(part?.text ?? "")).join("").trim();
  }
  return String(value ?? "").trim();
}

function cellMinutes(cell: ExcelCell, date1904 = false) {
  // A planilha enviada usa o sistema de datas 1904. Quando o ExcelJS
  // materializa uma duração como Date, getHours()/getMinutes() aplica o fuso
  // histórico de São Paulo e transforma 00:00 em 20:53. Recuperamos o serial
  // usando o epoch correto do próprio arquivo.
  const value: any = cell.value;
  if (value && typeof value === "object" && "result" in value) {
    return cellMinutesFromValue(value.result, date1904);
  }
  return cellMinutesFromValue(value, date1904);
}

function cellMinutesFromText(text: string): number | null {
  const normalized = text.replace(/\u00a0/g, " ").trim();
  if (!normalized) return 0;
  const hm = normalized.match(/^(-)?(\d+):(\d{1,2})(?::\d{1,2})?$/);
  if (hm) {
    const sign = hm[1] ? -1 : 1;
    return sign * (Number(hm[2]) * 60 + Number(hm[3]));
  }
  const decimal = Number(normalized.replace(",", "."));
  return Number.isFinite(decimal) ? Math.round(decimal * 60) : null;
}

function cellMinutesFromValue(value: any, date1904 = false): number {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const excelEpochUtc = date1904
      ? Date.UTC(1904, 0, 1)
      : Date.UTC(1899, 11, 30);
    return Math.round((value.getTime() - excelEpochUtc) / 60000);
  }
  if (typeof value === "number") {
    return Math.round(value * 24 * 60);
  }
  const text = excelValueText(value);
  const parsed = cellMinutesFromText(text);
  return parsed ?? 0;
}


function rowKey(sheet: string, employeeName: string, startDate: string, endDate: string) {
  return [sheet, normalizeName(employeeName), startDate, endDate].join("|");
}

function buildEmployeeIndex(employees: Employee[]) {
  const exact = new Map<string, Employee>();
  for (const employee of employees) exact.set(normalizeName(employee.full_name), employee);
  return exact;
}

function resolveEmployee(name: string, employees: Employee[], exact: Map<string, Employee>, aliases: Record<string, string>) {
  const normalized = normalizeName(name);
  const aliasId = aliases[normalized];
  if (aliasId) {
    const aliased = employees.find(e => e.id === aliasId);
    if (aliased) return { employee: aliased, ambiguous: false };
  }
  const direct = exact.get(normalized);
  if (direct) return { employee: direct, ambiguous: false };

  const candidates = employees.filter(employee => {
    const full = normalizeName(employee.full_name);
    return full === normalized || full.includes(normalized) || normalized.includes(full);
  });
  if (candidates.length === 1) return { employee: candidates[0], ambiguous: false };
  return { employee: null, ambiguous: candidates.length > 1 };
}

async function readWorkbookRows(
  workbook: ExcelWorkbook,
  employees: Employee[],
  periods: Period[],
  aliases: Record<string, string>,
) {
  const exact = buildEmployeeIndex(employees);
  const output: PreviewRow[] = [];
  for (const worksheet of workbook.worksheets) {
    let currentEmployee = "";
    for (let r = 1; r <= worksheet.rowCount; r += 1) {
      const row = worksheet.getRow(r);
      const b = excelCellText(row.getCell(2));
      const c = excelCellText(row.getCell(3));

      if (b.toUpperCase() === "EMPRESA" && c.toUpperCase() === "FUNCIONÁRIO") {
        currentEmployee = excelCellText(worksheet.getRow(r + 1).getCell(3));
        continue;
      }

      if (!currentEmployee) continue;
      const range = parseRange(b);
      // Algumas linhas da planilha possuem conteúdo na coluna B que não é uma
      // competência. Não podemos acessar startDate/endDate antes de validar o range.
      if (!range) continue;

      // Considera todas as competências encontradas na planilha. Isso é importante
      // para recuperar históricos de funcionários que já foram desligados.

      const resolved = resolveEmployee(currentEmployee, employees, exact, aliases);
      const period = periods.find(p => p.start_date === range.startDate);
      const date1904 = Boolean((workbook as any).properties?.date1904);
      const debit = cellMinutes(row.getCell(3), date1904);
      const he60 = cellMinutes(row.getCell(4), date1904);
      const he60Night = cellMinutes(row.getCell(5), date1904);
      const he100 = cellMinutes(row.getCell(6), date1904);
      const he100Night = cellMinutes(row.getCell(7), date1904);
      const night = cellMinutes(row.getCell(8), date1904);
      // O saldo oficial é o TOTAL SALDO da própria linha da planilha (coluna I).
      // Não recalcular, não incluir NOT e não misturar valores de outras linhas.
      const saldo = cellMinutes(row.getCell(9), date1904);
      const interjornadaColumn = worksheet.name === "SEV.EXC.EMP" ? 14 : 19;
      const interjornada = cellMinutes(row.getCell(interjornadaColumn), date1904);

      let status: PreviewRow["status"] = "ok";
      let message = "Pronto para importar";
      if (!resolved.employee) {
        status = "nao_encontrado";
        message = resolved.ambiguous ? "Nome abreviado corresponde a mais de um funcionário" : "Funcionário não encontrado";
      } else if (spansScheduleTransition(range.startDate, range.endDate)) {
        status = "intervalo_fora_competencia";
        message = "Separe os totais da planilha em duas competências, com corte em 16/12/2026.";
      } else if (!period) {
        status = "competencia_nao_encontrada";
        message = "Crie esta competência no Fechamento antes de importar";
      } else if (range.endDate > period.end_date) {
        const endDateLabel = `${range.endDate.slice(8, 10)}/${range.endDate.slice(5, 7)}/${range.endDate.slice(0, 4)}`;
        const periodEndLabel = `${period.end_date.slice(8, 10)}/${period.end_date.slice(5, 7)}/${period.end_date.slice(0, 4)}`;
        const endMatchesTermination = Boolean(
          resolved.employee?.termination_date &&
          resolved.employee.termination_date === range.endDate &&
          range.endDate > period.end_date
        );
        if (endMatchesTermination) {
          // Em planilhas de desligamento, o intervalo da linha pode chegar até a
          // data de desligamento mesmo quando as horas consolidadas pertencem à
          // competência iniciada no range.startDate. Preservamos todo o total
          // na competência encontrada e ancoramos a data do lançamento no fim dela.
          status = "ok";
          message = `Intervalo da planilha vai até o desligamento em ${endDateLabel}; as horas desta linha serão mantidas na competência encerrada em ${periodEndLabel}. Registre atestados/ocorrências posteriores na competência seguinte separadamente.`;
        } else {
          status = "intervalo_fora_competencia";
          message = `O intervalo termina em ${endDateLabel}, mas a competência termina em ${periodEndLabel}. Separe e confirme as horas antes de importar.`;
        }
      }

      output.push({
        id: rowKey(worksheet.name, currentEmployee, range.startDate, range.endDate),
        sheet: worksheet.name,
        rowNumber: r,
        employeeName: currentEmployee,
        employeeId: resolved.employee?.id ?? null,
        periodId: period?.id ?? null,
        startDate: range.startDate,
        endDate: range.endDate,
        debit, he60, he60Night, he100, he100Night, night, interjornada, saldo,
        status, message,
        employeeStatus: resolved.employee?.status ?? "",
      });
    }
  }
  return output;
}

export function SincronizarPlanilha() {
  const inputRef = useRef<HTMLInputElement>(null);
  const workbookRef = useRef<ExcelWorkbook | null>(null);
  const templateBufferRef = useRef<ArrayBuffer | null>(null);
  const fileNameRef = useRef("planilha-atualizada.xlsx");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [syncChanges, setSyncChanges] = useState<SyncChange[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [aliases, setAliases] = useState<Record<string, string>>(() => {
    if (typeof window === "undefined
import { spansScheduleTransition } from "@/lib/period-schedule";") return {};
    try { return JSON.parse(window.localStorage.getItem("dp-success:xlsx-aliases") || "{}"); } catch { return {}; }
  });

  const counts = useMemo(() => ({
    ok: rows.filter(r => r.status === "ok").length,
    unmatched: rows.filter(r => r.status === "nao_encontrado").length,
    missingPeriod: rows.filter(r => r.status === "competencia_nao_encontrada").length,
    intervalOutsidePeriod: rows.filter(r => r.status === "intervalo_fora_competencia").length,
  }), [rows]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const saved = await loadTemplateLocally();
        if (!saved || !active) return;
        const { default: ExcelJS } = await import("exceljs");
        const { employees: loadedEmployees, periods: loadedPeriods } = await ensureBase();
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(saved.buffer);
        const parsed = await readWorkbookRows(workbook, loadedEmployees, loadedPeriods, aliases);
        if (!active) return;
        workbookRef.current = workbook;
        templateBufferRef.current = saved.buffer;
        fileNameRef.current = saved.name.replace(/\.xlsx$/i, "") + " - atualizada.xlsx";
        setFileName(saved.name);
        setRows(parsed);
        setSelectedIds(parsed.filter(r => r.status === "ok").map(r => r.id));
        setMessage("Modelo salvo neste navegador foi recuperado. Você pode importar, lançar manualmente e atualizar a planilha.");
      } catch {
        // Se não houver um modelo local válido, a tela continua normalmente.
      }
    })();
    return () => { active = false; };
  }, []);

  async function ensureBase() {
    const [employeesResult, periodResult] = await Promise.all([
      supabase.from("employees").select("id,full_name,status,termination_date").order("full_name"),
      fetchPeriods(),
    ]);
    if (employeesResult.error) throw new Error(employeesResult.error.message);
    setEmployees(employeesResult.data ?? []);
    setPeriods(periodResult);
    return { employees: employeesResult.data ?? [], periods: periodResult };
  }

  async function readFile(file: File) {
    setLoading(true); setError(""); setMessage("");
    try {
      const { employees: loadedEmployees, periods: loadedPeriods } = await ensureBase();
      const { default: ExcelJS } = await import("exceljs");
      const buffer = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer);
      await saveTemplateLocally(buffer, file.name);
      const parsed = await readWorkbookRows(workbook, loadedEmployees, loadedPeriods, aliases);
      if (!parsed.length) throw new Error("Não encontrei linhas de competências na planilha.");
      workbookRef.current = workbook;
      templateBufferRef.current = buffer;
      fileNameRef.current = file.name.replace(/\.xlsx$/i, "") + " - atualizada.xlsx";
      setFileName(file.name);
      setRows(parsed);
      setSelectedIds(parsed.filter(r => r.status === "ok").map(r => r.id));
      setMessage("Planilha lida. Confira os funcionários antes de importar.");
    } catch (e) {
      workbookRef.current = null;
      setRows([]);
      setError(e instanceof Error ? e.message : "Não foi possível ler a planilha.");
    } finally {
      setLoading(false);
    }
  }

  function saveAlias(row: PreviewRow, employeeId: string) {
    const next = { ...aliases, [normalizeName(row.employeeName)]: employeeId };
    setAliases(next);
    window.localStorage.setItem("dp-success:xlsx-aliases", JSON.stringify(next));
    setRows(current => current.map(item => item.id === row.id ? { ...item, employeeId, status: "ok", message: "Funcionário associado" } : item));
    setSelectedIds(current => current.includes(row.id) ? current : [...current, row.id]);
  }

  async function importSelected() {
    if (!workbookRef.current) return;
    const selected = rows.filter(r => selectedIds.includes(r.id) && r.status === "ok" && r.employeeId && r.periodId);
    if (!selected.length) return setError("Selecione pelo menos uma linha válida para importar.");
    setLoading(true); setError(""); setMessage("");
    try {
      const db = supabase as any;
      const { data: auth } = await supabase.auth.getUser();
      let imported = 0;

      for (const row of selected) {
        const groupId = crypto.randomUUID();
        const sourceToken = `[XLSX_IMPORT:${row.sheet}|${normalizeName(row.employeeName)}|${row.startDate}|${row.endDate}]`;

        const existingCredits = await db.from("overtime_records")
          .select("id,launch_group_id,notes")
          .eq("employee_id", row.employeeId)
          .eq("period_id", row.periodId)
          .ilike("notes", `%${sourceToken}%`);
        if (existingCredits.error) throw new Error(existingCredits.error.message);

        const existingDebits = await db.from("bank_hours")
          .select("id,launch_group_id,justification")
          .eq("employee_id", row.employeeId)
          .eq("period_id", row.periodId)
          .eq("kind", "debito")
          .ilike("justification", `%${sourceToken}%`);
        if (existingDebits.error) throw new Error(existingDebits.error.message);

        const oldIds = [
          ...(existingCredits.data ?? []).map((x: any) => x.id),
          ...(existingDebits.data ?? []).map((x: any) => x.id),
        ];
        if (oldIds.length) {
          const oldCreditIds = (existingCredits.data ?? []).map((x: any) => x.id);
          const oldDebitIds = (existingDebits.data ?? []).map((x: any) => x.id);
          if (oldCreditIds.length) {
            const del = await db.from("overtime_records").delete().in("id", oldCreditIds);
            if (del.error) throw new Error(del.error.message);
          }
          if (oldDebitIds.length) {
            const del = await db.from("bank_hours").delete().in("id", oldDebitIds);
            if (del.error) throw new Error(del.error.message);
          }
        }

        // A data da linha pode ser a data de desligamento, posterior ao fim
        // da competência que contém as horas consolidadas. Grave o lançamento
        // dentro da competência vinculada, sem mover o total para o período seguinte.
        const launchDate = row.endDate > (periods.find(p => p.id === row.periodId)?.end_date ?? row.endDate)
          ? (periods.find(p => p.id === row.periodId)?.end_date ?? row.endDate)
          : row.endDate;
        const creditRows: any[] = [];
        const addCredit = (type: CreditType, minutes: number) => {
          if (minutes <= 0) return;
          creditRows.push({
            employee_id: row.employeeId,
            reference_date: launchDate,
            period_id: row.periodId,
            minutes,
            launch_type: type,
            rate_percent: CREDIT_TYPES[type].ratePercent,
            launch_group_id: groupId,
            notes: `${sourceToken} ${CREDIT_TYPES[type].label}`,
          });
        };
        addCredit("HE_60", row.he60);
        addCredit("HE_60_NOTURNO", row.he60Night);
        addCredit("HE_100", row.he100);
        addCredit("HE_100_NOTURNO", row.he100Night);
        addCredit("ADICIONAL_NOTURNO", row.night);
        addCredit("INTERJORNADA_50", row.interjornada);

        if (creditRows.length) {
          const result = await db.from("overtime_records").insert(creditRows);
          if (result.error) throw new Error(result.error.message);
        }
        if (row.debit > 0) {
          const result = await db.from("bank_hours").insert({
            employee_id: row.employeeId,
            entry_date: launchDate,
            period_id: row.periodId,
            kind: "debito",
            minutes: row.debit,
            previous_balance_minutes: 0,
            balance_minutes: 0,
            justification: `${sourceToken} Débito / atraso importado da planilha`,
            launch_group_id: groupId,
            created_by: auth.user?.id ?? null,
          });
          if (result.error) throw new Error(result.error.message);
        }
        imported += 1;
      }

      setMessage(`${imported} competência(s)/funcionário(s) importada(s). Saldo do mês não foi lançado separadamente: o DP Success calcula o saldo a partir da composição.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao importar os lançamentos.");
    } finally {
      setLoading(false);
    }
  }

  async function discardSpreadsheet() {
    if (!window.confirm("Desconsiderar a planilha atual? Isso apenas remove a planilha carregada desta tela e do navegador. Nenhum dado já importado para o DP Success será excluído.")) return;
    try {
      if (typeof indexedDB !== "undefined
import { spansScheduleTransition } from "@/lib/period-schedule";") {
        await new Promise<void>((resolve, reject) => {
          const request = indexedDB.open(TEMPLATE_DB, 1);
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction(TEMPLATE_STORE, "readwrite");
            tx.objectStore(TEMPLATE_STORE).delete("current");
            tx.oncomplete = () => { db.close(); resolve(); };
            tx.onerror = () => { db.close(); reject(tx.error); };
          };
        });
      }
      workbookRef.current = null;
      templateBufferRef.current = null;
      fileNameRef.current = "planilha-atualizada.xlsx";
      setFileName("");
      setRows([]);
      setSelectedIds([]);
      setMessage("Planilha desconsiderada. Nenhum lançamento do DP Success foi excluído.");
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível desconsiderar a planilha.");
    }
  }


  function isNonZeroComposition(composition: Record<string, number>, debit: number) {
    return debit > 0 || Object.values(composition).some(value => Number(value) > 0);
  }

  async function getCurrentSyncData(periodIdsOverride?: string[]) {
    const db = supabase as any;
    const allPeriods = await fetchPeriods();
    setPeriods(allPeriods);
    const periodIds = periodIdsOverride?.length ? periodIdsOverride : allPeriods.map(p => p.id);

    const [creditResult, debitResult] = await Promise.all([
      periodIds.length
        ? db.from("overtime_records").select("employee_id,minutes,launch_type,period_id").in("period_id", periodIds)
        : Promise.resolve({ data: [], error: null }),
      periodIds.length
        ? db.from("bank_hours").select("employee_id,minutes,period_id,kind").eq("kind", "debito").in("period_id", periodIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (creditResult.error) throw new Error(creditResult.error.message);
    if (debitResult.error) throw new Error(debitResult.error.message);

    const creditMap = new Map<string, Record<string, number>>();
    for (const row of creditResult.data ?? []) {
      const key = `${row.employee_id}|${row.period_id ?? ""}`;
      const item = creditMap.get(key) ?? {};
      item[row.launch_type] = (item[row.launch_type] ?? 0) + Math.abs(Number(row.minutes) || 0);
      creditMap.set(key, item);
    }

    const debitMap = new Map<string, number>();
    for (const row of debitResult.data ?? []) {
      const key = `${row.employee_id}|${row.period_id ?? ""}`;
      debitMap.set(key, (debitMap.get(key) ?? 0) + Math.abs(Number(row.minutes) || 0));
    }
    return { allPeriods, creditMap, debitMap };
  }

  const minutesOf = (composition: Record<string, number>, key: string) => composition[key] ?? 0;

  function compositionLabel(composition: Record<string, number>, debit: number) {
    const parts: string[] = [];
    if (debit > 0) parts.push(`Débito ${minutesToHours(debit)}`);
    if (minutesOf(composition, "HE_60") > 0) parts.push(`HE 60% ${minutesToHours(minutesOf(composition, "HE_60"))}`);
    if (minutesOf(composition, "HE_60_NOTURNO") > 0) parts.push(`60%+20% ${minutesToHours(minutesOf(composition, "HE_60_NOTURNO"))}`);
    if (minutesOf(composition, "HE_100") > 0) parts.push(`HE 100% ${minutesToHours(minutesOf(composition, "HE_100"))}`);
    if (minutesOf(composition, "HE_100_NOTURNO") > 0) parts.push(`100%+20% ${minutesToHours(minutesOf(composition, "HE_100_NOTURNO"))}`);
    if (minutesOf(composition, "ADICIONAL_NOTURNO") > 0) parts.push(`Noturno ${minutesToHours(minutesOf(composition, "ADICIONAL_NOTURNO"))}`);
    if (minutesOf(composition, "INTERJORNADA_50") > 0) parts.push(`Interj. ${minutesToHours(minutesOf(composition, "INTERJORNADA_50"))}`);
    return parts.join(" · ") || "Sem movimentação";
  }

  function sameComposition(row: PreviewRow, composition: Record<string, number>, debit: number) {
    return row.debit === debit
      && row.he60 === minutesOf(composition, "HE_60")
      && row.he60Night === minutesOf(composition, "HE_60_NOTURNO")
      && row.he100 === minutesOf(composition, "HE_100")
      && row.he100Night === minutesOf(composition, "HE_100_NOTURNO")
      && row.night === minutesOf(composition, "ADICIONAL_NOTURNO")
      && row.interjornada === minutesOf(composition, "INTERJORNADA_50");
  }

  async function buildSyncPreview() {
    if (!workbookRef.current) {
      setError("Importe uma planilha antes de verificar as competências pendentes.");
      return;
    }

    setPreviewLoading(true);
    setError("");
    setMessage("");

    try {
      const { data: periodData, error: periodError } = await supabase
        .from("time_periods")
        .select("id,reference_year,reference_month,start_date,end_date,status")
        .order("start_date", { ascending: true });

      if (periodError) throw new Error(`Competências: ${periodError.message}`);

      const currentPeriods = (periodData ?? []) as Period[];
      if (!currentPeriods.length) throw new Error("Nenhuma competência foi encontrada no DP Success.");

      const periodIds = currentPeriods.map(period => period.id);
      const employeeIds = employees.map(employee => employee.id);
      const db = supabase as any;

      const [creditResult, debitResult] = await Promise.all([
        periodIds.length && employeeIds.length
          ? db.from("overtime_records").select("employee_id,period_id").in("period_id", periodIds).in("employee_id", employeeIds)
          : Promise.resolve({ data: [], error: null }),
        periodIds.length && employeeIds.length
          ? db.from("bank_hours").select("employee_id,period_id,kind").eq("kind", "debito").in("period_id", periodIds).in("employee_id", employeeIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (creditResult.error) throw new Error(creditResult.error.message);
      if (debitResult.error) throw new Error(debitResult.error.message);

      // Uma competência é considerada salva quando já existe pelo menos um
      // lançamento dela no DP Success (crédito ou débito).
      const savedKeys = new Set<string>();
      for (const item of creditResult.data ?? []) {
        savedKeys.add(`${item.employee_id}|${item.period_id}`);
      }
      for (const item of debitResult.data ?? []) {
        savedKeys.add(`${item.employee_id}|${item.period_id}`);
      }

      const pending = new Map<string, { row: PreviewRow; period: Period }>();

      for (const row of rows) {
        if (row.status !== "ok" || !row.employeeId || !row.periodId) continue;

        const employee = employees.find(item => item.id === row.employeeId);
        if (!employee) continue;

        const normalizedStatus = String(employee.status ?? "").toLowerCase();
        const isInactive = ["inativo", "inactive", "desligado"].includes(normalizedStatus);
        if (!isInactive) continue;

        if (!isNonZeroComposition({
          HE_60: row.he60,
          HE_60_NOTURNO: row.he60Night,
          HE_100: row.he100,
          HE_100_NOTURNO: row.he100Night,
          ADICIONAL_NOTURNO: row.night,
          INTERJORNADA_50: row.interjornada,
        }, row.debit)) continue;

        const key = `${row.employeeId}|${row.periodId}`;
        if (savedKeys.has(key) || pending.has(key)) continue;

        const period = currentPeriods.find(item => item.id === row.periodId);
        if (!period) continue;

        pending.set(key, { row, period });
      }

      const changes: SyncChange[] = [...pending.values()].map(({ row, period }) => ({
        id: `pendente|${row.employeeId}|${period.id}`,
        kind: "nova_linha",
        sheet: row.sheet,
        employeeName: row.employeeName,
        periodLabel: periodRangeLabel({
          start_date: period.start_date,
          end_date: period.end_date,
        }),
        details: compositionLabel(
          {
            HE_60: row.he60,
            HE_60_NOTURNO: row.he60Night,
            HE_100: row.he100,
            HE_100_NOTURNO: row.he100Night,
            ADICIONAL_NOTURNO: row.night,
            INTERJORNADA_50: row.interjornada,
          },
          row.debit,
        ),
        employeeStatus: row.employeeStatus || "inativo",
      }));

      setPeriods(currentPeriods);
      setSelectedIds([...pending.values()].map(({ row }) => row.id));
      setSyncChanges(changes);
      setPreviewOpen(true);

      if (!changes.length) {
        setMessage("Nenhuma competência pendente de funcionário inativo foi encontrada.");
      } else {
        setMessage(`Encontrei ${changes.length} competência(s) de funcionário(s) inativo(s) que ainda não estão salvas no DP Success.`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível verificar as competências pendentes.");
    } finally {
      setPreviewLoading(false);
    }
  }

  const actionAllowed = typeof document === "undefined
import { spansScheduleTransition } from "@/lib/period-schedule";" || !document.body.classList.contains("role-consulta");

  return (
    <ScreenShell
      section="Fechamento de Ponto"
      title="Sincronizar planilha"
      name="Sincronizar Planilha"
      subtitle="Identifique competências ainda não salvas no DP Success, inclusive de funcionários já inativos, e importe somente o que estiver faltando."
      error={error}
      actions={actionAllowed ? <>
        <button data-role-sensitive className={btnOutline} onClick={() => inputRef.current?.click()} disabled={loading}><Upload className="h-4 w-4" /> Importar planilha</button>
        <button data-role-sensitive className={btnPrimary} onClick={() => void buildSyncPreview()} disabled={!workbookRef.current || loading || previewLoading}><RefreshCw className="h-4 w-4" /> {previewLoading ? "Verificando..." : "Ver competências pendentes"}</button>
        <button data-role-sensitive className={btnOutline} onClick={() => void discardSpreadsheet()} disabled={loading || !rows.length}><AlertTriangle className="h-4 w-4" /> Desconsiderar planilha</button>
      </> : undefined
import { spansScheduleTransition } from "@/lib/period-schedule";}
    >
      <input ref={inputRef} type="file" accept=".xlsx" className="hidden" onChange={e => { const file = e.target.files?.[0]; if (file) void readFile(file); e.currentTarget.value = ""; }} />

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <Card className="p-5"><FileSpreadsheet className="h-5 w-5 text-primary" /><p className="mt-3 text-sm text-muted-foreground">Linhas encontradas</p><p className="mt-1 text-2xl font-bold">{rows.length}</p></Card>
        <Card className="p-5"><CheckCircle2 className="h-5 w-5 text-primary" /><p className="mt-3 text-sm text-muted-foreground">Prontas</p><p className="mt-1 text-2xl font-bold">{counts.ok}</p></Card>
        <Card className="p-5"><AlertTriangle className="h-5 w-5 text-warning" /><p className="mt-3 text-sm text-muted-foreground">Precisam de conferência</p><p className="mt-1 text-2xl font-bold">{counts.unmatched + counts.missingPeriod + counts.intervalOutsidePeriod}</p></Card>
      </div>

      <Card className="mt-6 p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold">Fluxo de teste</h2>
            <p className="mt-1 text-sm text-muted-foreground">1) importe a planilha · 2) o sistema identifica os funcionários inativos · 3) verifica quais competências já estão salvas · 4) selecione as pendentes e importe para o DP Success.</p>
          </div>
          {actionAllowed && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                className={btnOutline}
                disabled={loading || !selectedIds.length}
                onClick={() => setSelectedIds([])}
              >
                Desmarcar todas
              </button>
              <button data-role-sensitive className={btnPrimary} disabled={loading || !selectedIds.length} onClick={() => void importSelected()}>
                <RefreshCw className="h-4 w-4" /> {loading ? "Importando..." : `Importar ${selectedIds.length} selecionada(s)`}
              </button>
            </div>
          )}
        </div>
        {fileName && <p className="mt-3 text-xs text-muted-foreground">Arquivo: {fileName}</p>}
      </Card>

      {message && <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-primary">{message}</div>}

      {previewOpen && (
        <Card className="mt-6 overflow-hidden border-primary/20">
          <div className="border-b bg-primary/5 p-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-bold">Pré-visualização da atualização</h2>
                <p className="mt-1 text-sm text-muted-foreground">O sistema comparou os lançamentos atuais do DP Success com a planilha salva neste navegador.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="rounded-lg border bg-background px-4 py-2 text-center"><p className="text-xs text-muted-foreground">Novas linhas</p><p className="text-xl font-bold text-primary">{syncChanges.filter(c => c.kind === "nova_linha").length}</p></div>
                
                
              </div>
            </div>
            <p className="mt-4 text-sm font-semibold">
              {syncChanges.length === 0 ? "Nenhuma competência pendente foi identificada." : `${syncChanges.length} competência(s) pendente(s) encontrada(s) para importação.`}
            </p>
          </div>
          {syncChanges.length > 0 ? (
            <>
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-background text-left text-xs"><tr><th className="px-4 py-3">Status</th><th className="px-4 py-3">Funcionário</th><th className="px-4 py-3">Competência</th><th className="px-4 py-3">Detalhes</th></tr></thead>
                  <tbody>{syncChanges.map(change => (
                    <tr key={change.id} className="border-t align-top">
                      <td className="px-4 py-3 font-semibold whitespace-nowrap"><span className="text-primary">Pendente</span></td>
                      <td className="px-4 py-3 font-medium">{change.employeeName}<div className="text-xs font-normal text-warning">Inativo</div></td>
                      <td className="px-4 py-3 whitespace-nowrap">{change.periodLabel}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{change.details}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              <div className="border-t p-5"><p className="text-sm text-muted-foreground">As competências selecionadas serão importadas para o DP Success. A planilha original não será alterada.</p></div>

            </>
          ) : <div className="p-5"><p className="text-sm text-muted-foreground">Não há alterações para exportar.</p></div>}
        </Card>
      )}

      {rows.length > 0 && (
        <Card className="mt-6 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs">
                <tr>
                  <th className="px-4 py-3">Importar</th><th className="px-4 py-3">Funcionário</th><th className="px-4 py-3">Competência</th>
                  <th className="px-4 py-3">Débito</th><th className="px-4 py-3">HE 60%</th><th className="px-4 py-3">60%+20%</th>
                  <th className="px-4 py-3">HE 100%</th><th className="px-4 py-3">100%+20%</th><th className="px-4 py-3">Noturno</th><th className="px-4 py-3">Interj.</th><th className="px-4 py-3">Saldo (informativo)</th><th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.id} className="border-t align-top">
                    <td className="px-4 py-3">
                      <input type="checkbox" checked={selectedIds.includes(row.id)} disabled={row.status !== "ok"} onChange={e => setSelectedIds(current => e.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))} />
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {row.employeeName}
                      {row.status === "nao_encontrado" && (
                        <select className={`${inputCls} mt-2 min-w-[220px]`} value="" onChange={e => saveAlias(row, e.target.value)}>
                          <option value="">Associar a funcionário...</option>
                          {employees.map(employee => <option key={employee.id} value={employee.id}>{employee.full_name}</option>)}
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{periodRangeLabel({ start_date: row.startDate, end_date: row.endDate })}</td>
                    <td className="px-4 py-3">{minutesToHours(row.debit)}</td><td className="px-4 py-3">{minutesToHours(row.he60)}</td><td className="px-4 py-3">{minutesToHours(row.he60Night)}</td>
                    <td className="px-4 py-3">{minutesToHours(row.he100)}</td><td className="px-4 py-3">{minutesToHours(row.he100Night)}</td><td className="px-4 py-3">{minutesToHours(row.night)}</td>
                    <td className="px-4 py-3">{minutesToHours(row.interjornada)}</td><td className="px-4 py-3 font-semibold">{minutesToHours(row.saldo, true)}</td>
                    <td className="px-4 py-3 text-xs">{row.status === "ok" ? <span className="text-primary">{row.message}</span> : <span className="text-warning">{row.message}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {!rows.length && !loading && <Card className="mt-6 p-8 text-center text-sm text-muted-foreground">Envie a planilha de horas para começar. O sistema lê todas as competências encontradas, identifica funcionários inativos e mostra quais competências ainda não estão salvas antes da importação.</Card>}
    </ScreenShell>
  );
}