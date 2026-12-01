import { canSelectNewAttendanceEmployee } from "@/lib/attendance-employee";
import { ArrowLeft, ChevronDown, ChevronUp, Download, FileSpreadsheet, FileText, Pencil, Plus, Trash2 } from "lucide-react";
import * as XLSX from "xlsx";
import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { DocumentAuditImport } from "@/components/document-audit-import";
import { supabase } from "@/integrations/supabase/client";
import { CompanyFilter } from "@/components/company-filter";
import { todayInSaoPaulo } from "@/lib/period-schedule";

import { ScreenBrand } from "@/components/screen-brand";
type Employee = { id: string; full_name: string; registration?: string | null; status?: string; hire_date?: string | null; termination_date?: string | null; company_id?: string | null };
type OccType = { id: string; code: string; name: string; unit: string; requires_justification: boolean; affects_balance: boolean };
type HistoricalAbsence = {
  id: string;
  employee_id: string | null;
  employee_name: string;
  registration: string | null;
  period_id: string | null;
  period_start: string;
  period_end: string;
  reference_year: number;
  reference_month: number;
  absence_quantity: number;
  absence_display_date?: string | null;
  absence_display_end_date?: string | null;
  absence_display_type?: string | null;
  absence_display_quantity?: number | null;
  absence_display_justification?: string | null;
  absence_display_notes?: string | null;
};

type Occ = {
  id: string;
  employee_id: string;
  occurrence_type_id: string;
  period_id: string | null;
  occurrence_date: string;
  end_date: string | null;
  quantity: number | null;
  unit: string;
  justification: string | null;
  notes: string | null;
  employees?: { full_name: string } | null;
  occurrence_types?: { name: string; code: string } | null;
};

const ALLOWED_CODES = new Set([
  "folga_abonada",
  "folga_descontada",
  "falta_justificada",
  "falta_injustificada",
]);

const emptyForm = {
  employee_id: "",
  occurrence_type_id: "",
  occurrence_date: "",
  end_date: "",
  quantity: "",
  justification: "",
  notes: "",
};

export function Ocorrencias() {
  const [rows, setRows] = useState<Occ[]>([]);
  const [historicalAbsences, setHistoricalAbsences] = useState<HistoricalAbsence[]>([]);
  const [historicalEditing, setHistoricalEditing] = useState<HistoricalAbsence | null>(null);
  const [historicalForm, setHistoricalForm] = useState({ date: "", endDate: "", type: "", quantity: "", justification: "", notes: "" });
  const [historicalSaveError, setHistoricalSaveError] = useState("");
  const [historicalSaving, setHistoricalSaving] = useState(false);
  const [historicalAnnotationsReady, setHistoricalAnnotationsReady] = useState(true);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [types, setTypes] = useState<OccType[]>([]);
  const [periods, setPeriods] = useState<{ id: string; start_date: string; end_date: string; status?: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Occ | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [filterEmployee, setFilterEmployee] = useState("todos");
  const [companyFilter, setCompanyFilter] = useState("");
  const [filterPeriod, setFilterPeriod] = useState("todos");
  const [showAbsences, setShowAbsences] = useState(true);
  const [showDaysOff, setShowDaysOff] = useState(true);

  const visibleTypes = useMemo(
    () => types.filter(t => ALLOWED_CODES.has(t.code)),
    [types],
  );

  const selectedType = visibleTypes.find(t => t.id === form.occurrence_type_id);
  const selectedCode = selectedType?.code ?? "";
  const isFalta = ["folga_abonada", "folga_descontada", "falta_justificada", "falta_injustificada"].includes(selectedCode);

  const selectedEditingRecord = editing;
  const today = todayInSaoPaulo();
  const openPeriod = periods.find(period => period.status === "aberto" &&
    period.start_date <= form.occurrence_date && period.end_date >= form.occurrence_date)
    ?? periods.find(period => period.status === "aberto" && period.start_date <= today);
  const employeesForDate = employees.filter(employee => {
    if (employee.id === selectedEditingRecord?.employee_id) return true;
    if (companyFilter && employee.company_id !== companyFilter) return false;
    const referenceDate = form.occurrence_date;
    const matchesDate = !referenceDate ||
      ((!employee.hire_date || employee.hire_date <= referenceDate) &&
       (!employee.termination_date || employee.termination_date >= referenceDate));
    return matchesDate && (selectedEditingRecord || canSelectNewAttendanceEmployee(employee, openPeriod));
  });

  async function load() {
    setError("");
    const { data, error } = await supabase
      .from("occurrences")
      .select("id,employee_id,occurrence_type_id,period_id,occurrence_date,end_date,quantity,unit,justification,notes,employees(full_name),occurrence_types(name,code)")
      .order("occurrence_date", { ascending: false });

    if (error) setError(error.message);
    else setRows(((data ?? []) as Occ[]).filter(row => ALLOWED_CODES.has(String(row.occurrence_types?.code ?? ""))));

    const db = supabase as any;
    const { data: historicalData, error: historicalError } = await db
      .from("historical_kpi_data")
      .select("id,employee_id,employee_name,registration,period_id,period_start,period_end,reference_year,reference_month,absence_quantity")
      .gt("absence_quantity", 0)
      .order("period_start", { ascending: false });
    if (historicalError) {
      setHistoricalAbsences([]);
      setError(previous => previous || historicalError.message);
      return;
    }

    const baseRows = (historicalData ?? []) as HistoricalAbsence[];
    const { data: annotations, error: annotationsError } = await db
      .from("historical_kpi_annotations")
      .select("historical_kpi_data_id,absence_display_date,absence_display_end_date,absence_display_type,absence_display_quantity,absence_display_justification,absence_display_notes")
      .in("historical_kpi_data_id", baseRows.map(row => row.id));
    setHistoricalAnnotationsReady(!annotationsError);
    const annotationById = new Map<string, any>(
      (annotations ?? []).map((item: any) => [item.historical_kpi_data_id, item]),
    );
    setHistoricalAbsences(baseRows.map(row => ({
      ...row,
      ...(annotationById.get(row.id) ?? {}),
    })));
  }

  async function loadOptions() {
    const [e, t, p] = await Promise.all([
      (supabase as any).from("employees").select("id,full_name,registration,status,hire_date,termination_date,company_id").order("full_name"),
      supabase.from("occurrence_types").select("id,code,name,unit,requires_justification,affects_balance").eq("active", true).order("name"),
      supabase.from("time_periods").select("id,start_date,end_date,status").order("start_date", { ascending: false }),
    ]);

    setEmployees((e.data ?? []) as Employee[]);
    setTypes((t.data ?? []) as OccType[]);
    setPeriods((p.data ?? []) as { id: string; start_date: string; end_date: string; status?: string }[]);
  }

  useEffect(() => {
    void load();
    void loadOptions();
  }, []);

  const selectedPeriod = periods.find(p => p.id === filterPeriod);
  const displayPeriodStart = (start: string, end: string) =>
    end === "2026-01-20" ? "2025-12-11" : start;
  const historicalDisplayStart = (row: HistoricalAbsence) =>
    row.absence_display_date || displayPeriodStart(row.period_start ?? "", row.period_end ?? "");
  const employeesForFilter = employees.filter(e => (!companyFilter || e.company_id === companyFilter) && (!selectedPeriod || ((!e.hire_date || e.hire_date <= selectedPeriod.end_date) && (!e.termination_date || e.termination_date >= selectedPeriod.start_date))));
  const companyEmployees = employees.filter(e => !companyFilter || e.company_id === companyFilter);
  const companyEmployeeIds = new Set(companyEmployees.map(e => e.id));
  const employeeIdByRegistration = new Map(employees.filter(e => e.registration).map(e => [String(e.registration).trim().toLowerCase(), e.id]));
  const employeeIdByName = new Map(employees.map(e => [e.full_name.trim().toLowerCase(), e.id]));
  const resolveHistoricalEmployeeId = (row: HistoricalAbsence) =>
    row.employee_id ||
    employeeIdByRegistration.get(String(row.registration ?? "").trim().toLowerCase()) ||
    employeeIdByName.get(String(row.employee_name ?? "").trim().toLowerCase()) ||
    null;
  const filteredRows = rows.filter(row =>
    companyEmployeeIds.has(row.employee_id) &&
    (filterEmployee === "todos" || row.employee_id === filterEmployee) &&
    (!selectedPeriod || (row.occurrence_date <= selectedPeriod.end_date && (row.end_date ?? row.occurrence_date) >= selectedPeriod.start_date))
  );
  const absenceRows = filteredRows.filter(row => ["falta_justificada", "falta_injustificada"].includes(String(row.occurrence_types?.code ?? "")));
  const daysOffRows = filteredRows.filter(row => ["folga_abonada", "folga_descontada"].includes(String(row.occurrence_types?.code ?? "")));
  const filteredHistoricalAbsences = historicalAbsences.filter(row => {
    const resolvedEmployeeId = resolveHistoricalEmployeeId(row);
    return (!companyFilter || (!!resolvedEmployeeId && companyEmployeeIds.has(resolvedEmployeeId))) &&
      (filterEmployee === "todos" || resolvedEmployeeId === filterEmployee) &&
      (!selectedPeriod || (String(row.period_start ?? "") <= selectedPeriod.end_date && String(row.period_end ?? "") >= selectedPeriod.start_date));
  });

  function startHistoricalEdit(row: HistoricalAbsence) {
    setHistoricalEditing(row);
    setHistoricalForm({
      date: row.absence_display_date ?? "",
      endDate: row.absence_display_end_date ?? "",
      type: visibleTypes.find(t => t.name === row.absence_display_type)?.id ?? visibleTypes.find(t => t.code === "falta_injustificada")?.id ?? visibleTypes[0]?.id ?? "",
      quantity: String(row.absence_display_quantity ?? row.absence_quantity ?? ""),
      justification: row.absence_display_justification ?? "",
      notes: row.absence_display_notes ?? "",
    });
    setHistoricalSaveError("");
  }

  async function saveHistoricalDisplay() {
    if (!historicalEditing) return;
    const quantity = Number(historicalForm.quantity);
    const selectedHistoricalType = visibleTypes.find(t => t.id === historicalForm.type);
    if (!selectedHistoricalType || !Number.isInteger(quantity) || quantity <= 0) {
      setHistoricalSaveError("Informe o tipo e uma quantidade válida igual ou maior que zero.");
      return;
    }
    if (historicalForm.endDate && historicalForm.date && historicalForm.endDate < historicalForm.date) {
      setHistoricalSaveError("A data final não pode ser anterior à data inicial.");
      return;
    }
    if (!historicalAnnotationsReady) {
      setHistoricalSaveError("Execute o SQL complementar das faltas históricas antes de salvar. Os registros originais continuam preservados.");
      return;
    }
    setHistoricalSaving(true);
    setHistoricalSaveError("");
    const db = supabase as any;
    const { error: saveError } = await db.from("historical_kpi_annotations").upsert({
      historical_kpi_data_id: historicalEditing.id,
      absence_display_date: historicalForm.date || null,
      absence_display_end_date: historicalForm.endDate || null,
      absence_display_type: selectedHistoricalType.name,
      absence_display_quantity: quantity,
      absence_display_justification: historicalForm.justification.trim() || null,
      absence_display_notes: historicalForm.notes.trim() || null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "historical_kpi_data_id" });
    setHistoricalSaving(false);
    if (saveError) {
      setHistoricalSaveError(saveError.message);
      return;
    }
    setHistoricalEditing(null);
    await load();
  }

  function displayHistoricalQuantity(row: HistoricalAbsence) {
    const value = row.absence_display_quantity ?? row.absence_quantity;
    return Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  }
  function periodLabel(period: { id: string; start_date: string; end_date: string; status?: string }) {
    return `${formatDate(displayPeriodStart(period.start_date, period.end_date))} a ${formatDate(period.end_date)}`;
  }

  function startNew() {
    setEditing(null);
    setForm({
      ...emptyForm,
      occurrence_type_id: visibleTypes.find(t => t.code === "falta_injustificada")?.id ?? visibleTypes[0]?.id ?? "",
    });
    setError("");
    setOpen(true);
  }

  function startEdit(row: Occ) {
    setEditing(row);
    setForm({
      employee_id: row.employee_id,
      occurrence_type_id: row.occurrence_type_id,
      occurrence_date: row.occurrence_date,
      end_date: row.end_date ?? "",
      quantity: row.quantity == null ? "" : String(row.quantity),
      justification: row.justification ?? "",
      notes: row.notes ?? "",
    });
    setError("");
    setOpen(true);
  }

  function changeType(id: string) {
    setForm({
      ...form,
      occurrence_type_id: id,
      quantity: "",
      end_date: "",
      justification: "",
    });
  }

  async function save() {
    setError("");
    if (!selectedEditingRecord) {
      const launchDate = form.occurrence_date;
      const endDate = form.end_date;
      if (openPeriod && ((launchDate && (launchDate < openPeriod.start_date || launchDate > openPeriod.end_date)) ||
        (endDate && (endDate < openPeriod.start_date || endDate > openPeriod.end_date)))) {
        setError("Informe uma data dentro da competência em aberto.");
        return;
      }
      const employeeId = form.employee_id;
      if (!openPeriod || (employeeId && !employeesForDate.some(employee => employee.id === employeeId))) {
        setError(openPeriod ? "Selecione um funcionário ativo na competência em aberto." : "Nenhuma competência de ponto em aberto.");
        return;
      }
    }

    if (!form.employee_id || !form.occurrence_type_id || !form.occurrence_date) {
      setError("Informe funcionário, tipo e data.");
      return;
    }

    if (isFalta && (!Number.isInteger(Number(form.quantity)) || Number(form.quantity) <= 0)) {
      setError("Informe uma quantidade de dias inteira e maior que zero.");
      return;
    }
    if (form.end_date && form.end_date < form.occurrence_date) {
      setError("A data final não pode ser anterior à data inicial.");
      return;
    }

    if (selectedType?.requires_justification && !form.justification.trim()) {
      setError("Este tipo de ocorrência exige justificativa.");
      return;
    }

    setSaving(true);

    const period = !editing ? openPeriod : periods.find(p => form.occurrence_date >= p.start_date && form.occurrence_date <= p.end_date);
    const quantity = Number(form.quantity);

    const notes = form.notes.trim() || null;

    const payload = {
      employee_id: form.employee_id,
      occurrence_type_id: form.occurrence_type_id,
      period_id: period?.id ?? null,
      occurrence_date: form.occurrence_date,
      end_date: form.end_date || null,
      quantity,
      unit: "dias",
      justification: form.justification.trim() || null,
      notes,

    };

    const result = editing
      ? await supabase.from("occurrences").update(payload).eq("id", editing.id)
      : await supabase.from("occurrences").insert(payload);

    setSaving(false);

    if (result.error) {
      setError(result.error.message);
      return;
    }

    setOpen(false);
    setEditing(null);
    setForm(emptyForm);
    await load();
  }

  async function remove(row: Occ) {
    if (!window.confirm(`Excluir a ocorrência de ${row.employees?.full_name ?? "funcionário"}?`)) return;

    setError("");
    const { error } = await supabase.from("occurrences").delete().eq("id", row.id);

    if (error) setError(error.message);
    else await load();
  }


  function getFilteredReportRows() {
    const reportRows: Record<string, unknown>[] = [
      ...absenceRows.map(row => ({
        "Funcionário": row.employees?.full_name ?? "",
        "Data inicial": formatDate(row.occurrence_date),
        "Data final": row.end_date ? formatDate(row.end_date) : "",
        "Tipo": row.occurrence_types?.name ?? "",
        "Quantidade": row.quantity ?? "",
        "Unidade": row.unit ?? "dias",
        "Justificativa": row.justification ?? "",
        "Observações": row.notes ?? "",
      })),
      ...daysOffRows.map(row => ({
        "Funcionário": row.employees?.full_name ?? "",
        "Data inicial": formatDate(row.occurrence_date),
        "Data final": row.end_date ? formatDate(row.end_date) : "",
        "Tipo": row.occurrence_types?.name ?? "",
        "Quantidade": row.quantity ?? "",
        "Unidade": row.unit ?? "dias",
        "Justificativa": row.justification ?? "",
        "Observações": row.notes ?? "",
      })),
      ...filteredHistoricalAbsences.map(row => ({
        "Funcionário": row.employee_name ?? "",
        "Data inicial": formatDate(historicalDisplayStart(row)),
        "Data final": formatDate(row.absence_display_end_date || row.period_end || ""),
        "Tipo": row.absence_display_type || "Falta",
        "Quantidade": row.absence_display_quantity ?? row.absence_quantity,
        "Unidade": "dias",
        "Justificativa": row.absence_display_justification ?? "",
        "Observações": row.absence_display_notes ?? "",
      })),
    ];
    return reportRows;
  }

  async function exportFilteredExcel() {
    const reportRows = getFilteredReportRows();
    if (!reportRows.length) { setError("Não há registros para exportar com os filtros selecionados."); return; }
    setError("");
    try {
      const ExcelJS = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "DP SUCCESS";
      workbook.subject = "Faltas e Folgas";
      workbook.title = "Faltas e Folgas";
      workbook.created = new Date();

      const columns = Object.keys(reportRows[0] ?? {}).map(key => {
        const values = reportRows.slice(0, 100).map(row => String(row[key] ?? ""));
        const width = Math.max(key.length + 4, ...values.map(value => Math.min(value.length + 2, 42)));
        return { header: key, key, width: Math.min(42, Math.max(12, width)) };
      });
      const worksheet = workbook.addWorksheet("Faltas e Folgas", {
        views: [{ state: "frozen", ySplit: 5, xSplit: 1 }],
      });
      const lastColumn = columns.length;
      worksheet.mergeCells(1, 1, 1, lastColumn);
      const titleCell = worksheet.getCell(1, 1);
      titleCell.value = "DP SUCCESS • FALTAS E FOLGAS";
      titleCell.font = { name: "Aptos Display", size: 16, bold: true, color: { argb: "FFFFFFFF" } };
      titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF123B3A" } };
      titleCell.alignment = { vertical: "middle", horizontal: "left" };
      worksheet.getRow(1).height = 30;

      worksheet.mergeCells(2, 1, 2, lastColumn);
      worksheet.getCell(2, 1).value = "Relatório conforme os filtros selecionados  |  Registros: " + reportRows.length + "  |  Exportado em: " + new Date().toLocaleString("pt-BR");
      worksheet.getCell(2, 1).font = { size: 11, bold: true, color: { argb: "FF123B3A" } };
      worksheet.getCell(2, 1).alignment = { vertical: "middle", wrapText: true };
      worksheet.getRow(2).height = 23;
      worksheet.addRow([]);
      worksheet.addRow([]);

      const headerRow = worksheet.addRow(columns.map(column => column.header));
      headerRow.height = 34;
      headerRow.eachCell(cell => {
        cell.font = { bold: true, color: { argb: "FF123B3A" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDDF7F0" } };
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
        cell.border = { bottom: { style: "thin", color: { argb: "FF06CAA0" } } };
      });

      for (const source of reportRows) {
        const row = worksheet.addRow(columns.map(column => source[column.key] ?? ""));
        row.eachCell((cell, columnNumber) => {
          cell.alignment = { vertical: "middle", horizontal: columnNumber >= 3 ? "center" : "left", wrapText: true };
          if (row.number % 2 === 0) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF5FAF8" } };
        });
        columns.forEach((column, index) => {
          const cell = row.getCell(index + 1);
          if (["Dias", "Quantidade"].includes(column.key) && typeof source[column.key] === "number") cell.numFmt = "0";
        });
      }

      columns.forEach((column, index) => { worksheet.getColumn(index + 1).width = column.width; });
      worksheet.autoFilter = { from: { row: 5, column: 1 }, to: { row: Math.max(5, worksheet.rowCount), column: lastColumn } };
      worksheet.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
      worksheet.properties.defaultRowHeight = 20;

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "dp-success-faltas-e-folgas-filtradas.xlsx";
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error("Erro ao exportar Excel filtrado:", error);
      setError("Não foi possível gerar o Excel. Tente novamente.");
    }
  }

  function exportFilteredPdf() {
    const reportRows = getFilteredReportRows();
    if (!reportRows.length) { setError("Não há registros para exportar com os filtros selecionados."); return; }
    setError("");
    const columns = Object.keys(reportRows[0] ?? {});
    const escapeHtml = (value: unknown) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const columnWeight = (key: string) => {
      const name = key.toLowerCase();
      if (/funcion.rio|employee/.test(name)) return 2.15;
      if (/observa|justific|descri|motivo/.test(name)) return 1.8;
      if (/data|in.cio|fim/.test(name)) return 0.9;
      if (/quantidade|dias|horas/.test(name)) return 0.85;
      return 1;
    };
    const totalWeight = columns.reduce((sum, key) => sum + columnWeight(key), 0);
    const colgroup = '<colgroup>' + columns.map(key => '<col style="width:' + (columnWeight(key) / totalWeight * 100).toFixed(3) + '%">').join("") + '</colgroup>';
    const tableHead = columns.map(column => "<th>" + escapeHtml(column) + "</th>").join("");
    const tableRows = reportRows.map(row => "<tr>" + columns.map(column => {
      const value = row[column];
      if (value == null || value === "") return "<td>—</td>";
      if (typeof value === "number" && ["Dias", "Quantidade"].includes(column)) return "<td>" + escapeHtml(Number.isInteger(value) ? String(value) : String(value)) + "</td>";
      return "<td>" + escapeHtml(value) + "</td>";
    }).join("") + "</tr>").join("");
    const printWindow = window.open("", "_blank");
    if (!printWindow) { setError("O navegador bloqueou a janela do PDF. Permita pop-ups para este site e tente novamente."); return; }
    printWindow.document.write("<!doctype html><html lang='pt-BR'><head><meta charset='utf-8'><title>Faltas e Folgas</title><style>" +
      "*{box-sizing:border-box}html,body{width:100%;margin:0;padding:0}body{font-family:Arial,sans-serif;color:#183735;font-size:7px;print-color-adjust:exact;-webkit-print-color-adjust:exact}" +
      "@page{size:A4 landscape;margin:7mm}.brand{background:#123b3a;color:#fff;padding:10px 14px;break-inside:avoid}.eyebrow{font-size:7px;letter-spacing:1.2px;color:#9debd8;font-weight:bold}h1{font-size:16px;margin:4px 0}.subtitle{font-size:8px;color:#d9f4ed;overflow-wrap:anywhere}.meta{display:flex;justify-content:space-between;gap:8px;background:#f0faf7;border:1px solid #d8eee7;color:#365b56;font-size:7px;padding:6px 8px;margin-top:5px}table{width:100%;max-width:100%;margin-top:8px;table-layout:fixed;border-collapse:collapse}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}th{background:#dff7f0;color:#123b3a;text-align:left;text-transform:uppercase;font-size:6.5px}th,td{border-bottom:1px solid #e1ece8;padding:3px 3px;line-height:1.2;vertical-align:top;overflow-wrap:anywhere;word-break:break-word;white-space:normal}tbody tr:nth-child(even){background:#f6faf9}.footer{margin-top:5px;padding-top:3px;border-top:1px solid #d8e8e3;color:#64817b}@media print{html,body{width:100%;height:auto}table{width:100%}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>" +
      "<header class='brand'><div class='eyebrow'>DP SUCCESS · GESTÃO DE PESSOAS</div><h1>Faltas e Folgas</h1><div class='subtitle'>Relatório conforme os filtros selecionados</div></header>" +
      "<div class='meta'><strong>Registros: " + reportRows.length + "</strong><span>Gerado em " + new Date().toLocaleString("pt-BR") + "</span></div><table>" + colgroup + "<thead><tr>" + tableHead + "</tr></thead><tbody>" + tableRows + "</tbody></table>" +
      "<div class='footer'>DP SUCCESS · Relatório gerencial · Documento para conferência interna</div></body></html>");
    printWindow.document.close();
    window.setTimeout(() => { printWindow.focus(); printWindow.print(); }, 700);
  }

  function displayQuantity(row: Occ) {
    return row.quantity == null ? "—" : String(Math.round(Number(row.quantity)));
  }

  function formatDate(value: string) {
    if (!value) return "—";
    const [year, month, day] = value.split("-");
    return `${day}/${month}/${year}`;
  }

  return (
    <div className="dp-screen min-h-screen bg-background">
      <header className="dp-screen-topbar border-b bg-card/80 px-4 py-4 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between">
          <a href="/" className="flex gap-2 text-sm text-muted-foreground">
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </a>
          <ScreenBrand name="Faltas e Folgas" />
        </div>
      </header>

      <main className="dp-screen-content mx-auto max-w-[1500px] px-4 py-5 sm:px-6 sm:py-6">
        <div className="relative isolate mb-6 overflow-hidden rounded-2xl bg-gradient-to-r from-[#102b35] via-[#123c40] to-[#075c50] px-5 py-6 text-white shadow-lg sm:px-7 sm:py-7 flex items-end justify-between gap-4 [&_p]:!text-white/75 [&_h1]:!text-white">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Ponto</p>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[30px]">Faltas e Folgas</h1>
            <p className="text-sm text-muted-foreground">
              Registre faltas e folgas em dias. Folga descontada é apenas informativa; folga abonada entra em abonos.
            </p>
          </div>
          <button data-role-sensitive onClick={startNew} className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
            <Plus className="mr-2 inline h-4 w-4" />
            Novo registro
          </button>
        </div>


        {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

        <div className="mb-4 flex justify-end"><DocumentAuditImport employees={employees} mode="absences" /></div>
        <Card className="mt-6 p-4">
          <div className="mb-3 text-sm font-medium">Filtros</div>
          <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="grid gap-1 text-sm"><span className="text-muted-foreground">Empresa</span><CompanyFilter value={companyFilter} onChange={value => { setCompanyFilter(value); setFilterEmployee("todos"); }} /></label>
            <label className="grid gap-1 text-sm"><span className="text-muted-foreground">Competência</span><select value={filterPeriod} onChange={e => { setFilterPeriod(e.target.value); setFilterEmployee("todos"); }} className="rounded-lg border bg-background px-3 py-2"><option value="todos">Todas as competências</option>{periods.map(p => <option key={p.id} value={p.id}>{periodLabel(p)}</option>)}</select></label>
            <label className="grid gap-1 text-sm"><span className="text-muted-foreground">Funcionário</span><select value={filterEmployee} onChange={e => setFilterEmployee(e.target.value)} className="rounded-lg border bg-background px-3 py-2"><option value="todos">Todos os funcionários</option>{employeesForFilter.map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}</select></label>
          </div>
        </Card>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={exportFilteredExcel} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            <FileSpreadsheet className="h-4 w-4" /> Exportar Excel
          </button>
          <button type="button" onClick={exportFilteredPdf} className="inline-flex items-center gap-2 rounded-lg border bg-card px-4 py-2.5 text-sm font-medium hover:bg-muted">
            <FileText className="h-4 w-4" /> Exportar PDF
          </button>
        </div>

        <Card className="mt-6 overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b p-4"><div><h2 className="font-semibold">Faltas</h2><p className="text-xs text-muted-foreground">{absenceRows.length + filteredHistoricalAbsences.length} registro(s)</p></div><button type="button" onClick={() => setShowAbsences(v => !v)} className="rounded-md border p-2 hover:bg-muted" title={showAbsences ? "Ocultar faltas" : "Mostrar faltas"} aria-label={showAbsences ? "Ocultar faltas" : "Mostrar faltas"}>{showAbsences ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button></div>
          {showAbsences && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="sticky top-0 z-10 bg-muted/95 text-xs text-muted-foreground backdrop-blur"><tr><th className="px-5 py-3">Funcionário</th><th className="px-5 py-3">Data</th><th className="px-5 py-3">Tipo</th><th className="px-5 py-3">Quantidade</th><th data-role-sensitive className="px-5 py-3 text-right">Ações</th></tr></thead><tbody className="divide-y">
            {absenceRows.length + filteredHistoricalAbsences.length === 0 && <tr><td colSpan={5} className="px-5 py-10 text-center text-muted-foreground">Nenhuma falta encontrada para os filtros selecionados.</td></tr>}
            {[...absenceRows.map(row => ({ kind: "official" as const, row, sortDate: row.occurrence_date })), ...filteredHistoricalAbsences.map(row => ({ kind: "historical" as const, row, sortDate: row.absence_display_date || historicalDisplayStart(row) }))].sort((a, b) => b.sortDate.localeCompare(a.sortDate)).map(item => item.kind === "official" ? (
              <tr key={"official-" + item.row.id} className="transition-colors hover:bg-muted/25">
                <td className="px-5 py-4 font-medium">{item.row.employees?.full_name ?? "—"}</td>
                <td className="px-5 py-4">{formatDate(item.row.occurrence_date)}{item.row.end_date ? " → " + formatDate(item.row.end_date) : ""}</td>
                <td className="px-5 py-4">{item.row.occurrence_types?.name ?? "—"}</td>
                <td className="px-5 py-4">{displayQuantity(item.row)}</td>
                <td data-role-sensitive className="px-5 py-4 text-right"><button data-role-sensitive onClick={() => startEdit(item.row)} className="mr-2 rounded-md border p-2" title="Editar"><Pencil className="h-4 w-4" /></button><button data-role-sensitive onClick={() => void remove(item.row)} className="rounded-md border p-2 text-destructive" title="Excluir"><Trash2 className="h-4 w-4" /></button></td>
              </tr>
            ) : (
              <tr key={"historical-" + item.row.id} className="transition-colors hover:bg-muted/25">
                <td className="px-5 py-4 font-medium">{item.row.employee_name}</td>
                <td className="px-5 py-4">{formatDate(item.row.absence_display_date || historicalDisplayStart(item.row))}{(item.row.absence_display_end_date || item.row.period_end) ? " → " + formatDate(item.row.absence_display_end_date || item.row.period_end) : ""}</td>
                <td className="px-5 py-4">{item.row.absence_display_type || "Falta importada da BASE"}</td>
                <td className="px-5 py-4">{displayHistoricalQuantity(item.row)}</td>
                <td data-role-sensitive className="px-5 py-4 text-right"><button data-role-sensitive onClick={() => startHistoricalEdit(item.row)} className="mr-2 rounded-md border p-2" title="Editar"><Pencil className="h-4 w-4" /></button><span className="inline-block px-2 text-xs text-muted-foreground" title="Registro histórico: não excluir dados originais">BASE</span></td>
              </tr>
            ))}
          </tbody></table></div>}
        </Card>

        <Card className="mt-6 overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b p-4"><div><h2 className="font-semibold">Folgas</h2><p className="text-xs text-muted-foreground">{daysOffRows.length} registro(s)</p></div><button type="button" onClick={() => setShowDaysOff(v => !v)} className="rounded-md border p-2 hover:bg-muted" title={showDaysOff ? "Ocultar folgas" : "Mostrar folgas"} aria-label={showDaysOff ? "Ocultar folgas" : "Mostrar folgas"}>{showDaysOff ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button></div>
          {showDaysOff && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="sticky top-0 z-10 bg-muted/95 text-xs text-muted-foreground backdrop-blur"><tr><th className="px-5 py-3">Funcionário</th><th className="px-5 py-3">Data</th><th className="px-5 py-3">Tipo</th><th className="px-5 py-3">Quantidade</th><th data-role-sensitive className="px-5 py-3 text-right">Ações</th></tr></thead><tbody className="divide-y">
            {daysOffRows.length === 0 && <tr><td colSpan={5} className="px-5 py-10 text-center text-muted-foreground">Nenhuma folga encontrada para os filtros selecionados.</td></tr>}
            {daysOffRows.map(row => <tr key={row.id} className="transition-colors hover:bg-muted/25"><td className="px-5 py-4 font-medium">{row.employees?.full_name ?? "—"}</td><td className="px-5 py-4">{formatDate(row.occurrence_date)}{row.end_date ? " → " + formatDate(row.end_date) : ""}</td><td className="px-5 py-4">{row.occurrence_types?.name ?? "—"}</td><td className="px-5 py-4">{displayQuantity(row)}</td><td data-role-sensitive className="px-5 py-4 text-right"><button data-role-sensitive onClick={() => startEdit(row)} className="mr-2 rounded-md border p-2" title="Editar"><Pencil className="h-4 w-4" /></button><button data-role-sensitive onClick={() => void remove(row)} className="rounded-md border p-2 text-destructive" title="Excluir"><Trash2 className="h-4 w-4" /></button></td></tr>)}
          </tbody></table></div>}
        </Card>
      </main>

      {historicalEditing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-xl p-6">
            <h2 className="text-xl font-bold">Editar registro</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Registro importado da BASE. As alterações abaixo são somente para visualização e não modificam a BASE original, os cálculos, abonos ou banco de horas.
            </p>
            <div className="mt-5 grid gap-x-6 gap-y-5 md:grid-cols-2">
              <div className="rounded-lg border bg-muted/30 px-3 py-2 text-sm md:col-span-2">
                <span className="text-muted-foreground">Funcionário: </span><strong>{historicalEditing.employee_name}</strong>
              </div>
              <select value={historicalForm.type} onChange={e => setHistoricalForm({ ...historicalForm, type: e.target.value })} className="rounded-lg border px-3 py-2 md:col-span-2">
                <option value="">Tipo de ocorrência</option>
                {visibleTypes.filter(t => ["falta_justificada", "falta_injustificada"].includes(t.code)).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <label className="grid gap-1 text-sm"><span>Data inicial</span><input type="date" value={historicalForm.date} onChange={e => setHistoricalForm({ ...historicalForm, date: e.target.value })} className="rounded-lg border px-3 py-2" /></label>
              <label className="grid gap-1 text-sm"><span>Data final</span><input type="date" value={historicalForm.endDate} onChange={e => setHistoricalForm({ ...historicalForm, endDate: e.target.value })} className="rounded-lg border px-3 py-2" /></label>
              <input type="number" min="0" step="1" placeholder="Quantidade de dias" value={historicalForm.quantity} onChange={e => setHistoricalForm({ ...historicalForm, quantity: e.target.value })} className="rounded-lg border px-3 py-2" />
              {visibleTypes.find(t => t.id === historicalForm.type)?.requires_justification && (
                <textarea placeholder="Justificativa" value={historicalForm.justification} onChange={e => setHistoricalForm({ ...historicalForm, justification: e.target.value })} className="rounded-lg border px-3 py-2 md:col-span-2" />
              )}
              <textarea placeholder="Observações" value={historicalForm.notes} onChange={e => setHistoricalForm({ ...historicalForm, notes: e.target.value })} className="rounded-lg border px-3 py-2 md:col-span-2" />
            </div>
            {historicalSaveError && <p className="mt-3 text-sm text-destructive">{historicalSaveError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setHistoricalEditing(null)} className="rounded-lg border px-4 py-2">Cancelar</button>
              <button data-role-sensitive disabled={historicalSaving} onClick={() => void saveHistoricalDisplay()} className="rounded-lg bg-primary px-4 py-2 text-primary-foreground">{historicalSaving ? "Salvando..." : "Salvar visualização"}</button>
            </div>
          </Card>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-xl p-6">
            <h2 className="text-xl font-bold">{editing ? "Editar registro" : "Novo registro"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Registre a falta ou folga e a quantidade de dias correspondente.
            </p>

            <div className="mt-5 grid gap-x-6 gap-y-5 md:grid-cols-2">
              <select value={form.employee_id} onChange={e => setForm({ ...form, employee_id: e.target.value })} className="rounded-lg border px-3 py-2 md:col-span-2">
                <option value="">{!selectedEditingRecord && !openPeriod ? "Nenhuma competência em aberto" : "Funcionário"}</option>
                {employeesForDate.map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>

              <select value={form.occurrence_type_id} onChange={e => changeType(e.target.value)} className="rounded-lg border px-3 py-2 md:col-span-2">
                <option value="">Tipo de ocorrência</option>
                {visibleTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>

              <input type="date" value={form.occurrence_date} onChange={e => setForm({ ...form, occurrence_date: e.target.value })} className="rounded-lg border px-3 py-2" />

              <input type="date" value={form.end_date} onChange={e => setForm({ ...form, end_date: e.target.value })} className="rounded-lg border px-3 py-2" />


                <input
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Quantidade de dias"
                  value={form.quantity}
                  onChange={e => setForm({ ...form, quantity: e.target.value })}
                  className="rounded-lg border px-3 py-2"
                />

              

              {selectedType?.requires_justification && (
                <textarea
                  placeholder="Justificativa"
                  value={form.justification}
                  onChange={e => setForm({ ...form, justification: e.target.value })}
                  className="rounded-lg border px-3 py-2 md:col-span-2"
                />
              )}

              <textarea
                placeholder="Observações"
                value={form.notes}
                onChange={e => setForm({ ...form, notes: e.target.value })}
                className="rounded-lg border px-3 py-2 md:col-span-2"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setOpen(false)} className="rounded-lg border px-4 py-2">Cancelar</button>
              <button data-role-sensitive disabled={saving} onClick={() => void save()} className="rounded-lg bg-primary px-4 py-2 text-primary-foreground">
                {saving ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
