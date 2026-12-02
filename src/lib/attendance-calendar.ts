import { fetchAllRows } from "@/lib/api/paginated-rows";
import { fetchAttendanceCertificates } from "@/lib/attendance-certificates";
import { supabase } from "@/integrations/supabase/client";

const occurrenceKinds: Record<string, { kind: "absence" | "dayOff" | "declaration"; title: string }> = {
  falta: { kind: "absence", title: "Falta" },
  falta_justificada: { kind: "absence", title: "Falta justificada" },
  falta_injustificada: { kind: "absence", title: "Falta injustificada" },
  folga: { kind: "dayOff", title: "Folga" },
  folga_abonada: { kind: "dayOff", title: "Folga abonada" },
  folga_descontada: { kind: "dayOff", title: "Folga descontada" },
  declaracao: { kind: "declaration", title: "Declaração" },
  declaracao_horas: { kind: "declaration", title: "Declaração de horas" },
};

export type AttendanceEvent = {
  id: string;
  employeeId: string;
  periodId: string | null;
  start: string;
  end: string;
  kind: "absence" | "dayOff" | "certificate" | "declaration";
  title: string;
};

export async function fetchAttendanceEvents(start: string, end: string, includeCalendarTypes = false) {
  const types = includeCalendarTypes ? Object.keys(occurrenceKinds) : ["falta", "falta_justificada", "falta_injustificada"];
  const [occurrences, certificates] = await Promise.all([
    fetchAllRows((from, to) => supabase.from("occurrences")
      .select("id,employee_id,period_id,occurrence_date,end_date,occurrence_types!inner(code)")
      .in("occurrence_types.code", types)
      .lte("occurrence_date", end)
      .or(`end_date.gte.${start},and(end_date.is.null,occurrence_date.gte.${start})`)
      .order("id").range(from, to)),
    fetchAttendanceCertificates(start, end),
  ]);
  const events: AttendanceEvent[] = [];
  for (const row of occurrences.data ?? []) {
    const type = occurrenceKinds[row.occurrence_types?.code];
    if (!type) continue;
    events.push({
      id: `ponto-${row.id}`, employeeId: row.employee_id, periodId: row.period_id,
      start: row.occurrence_date, end: row.end_date ?? row.occurrence_date, ...type,
    });
  }
  for (const row of certificates.data ?? []) {
    events.push({
      id: `atestado-${row.id}`, employeeId: row.employee_id, periodId: null,
      start: row.start_date, end: row.end_date, kind: "certificate", title: "Atestado",
    });
  }
  return { events, errors: [occurrences.error, certificates.error].filter(error => error !== null) };
}
