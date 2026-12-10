import { countWorkingWeekdays } from "./feriados";
import { dailyMinutesForPeriod } from "./period-schedule";

export const HISTORICAL_ATTENDANCE_CUTOFF = "2026-07-20";
const DAY_MS = 86400000;
const absenceCodes = new Set(["falta", "falta_justificada", "falta_injustificada"]);

type AttendancePeriod = { start_date: string; end_date: string; weekly_minutes?: number | null };

type AttendanceEmployee = {
  hireDate: string | null;
  terminationDate: string | null;
  status: string;
};

type AttendanceOccurrence = {
  quantity: number | null;
  unit: string | null;
  occurrence_types?: { code?: string | null } | null;
};

type AttendanceCertificate = Parameters<typeof certificateDaysInPeriod>[0];
type TimeRecord = { expected_minutes: number | null; worked_minutes: number | null };
type AttendanceOverride = {
  expected_minutes: number | null;
  worked_minutes: number | null;
  absence_quantity: number | null;
  allowance_minutes: number | null;
  declaration_minutes: number | null;
  certificate_minutes: number | null;
  debit_minutes: number | null;
};

export function employeeOverlapsPeriod(employee: AttendanceEmployee, period: AttendancePeriod) {
  return (!employee.hireDate || employee.hireDate <= period.end_date) &&
    (employee.terminationDate ? employee.terminationDate >= period.start_date : employee.status.trim().toLowerCase() === "ativo");
}

export function occurrenceMinutes(quantity: number | null, unit: string, dailyMinutes = 480) {
  const q = Number(quantity || 0);
  const u = unit.toLowerCase();
  if (u.startsWith("min")) return q;
  if (u.startsWith("hor")) return Math.round(q * 60);
  if (u.startsWith("dia")) return Math.round(q * dailyMinutes);
  return 0;
}

function dateNumber(date: string) {
  return Date.parse(date) / DAY_MS;
}

function certificateDaysInPeriod(
  certificate: { start_date: string; end_date: string; days: number },
  period: AttendancePeriod,
) {
  const start = dateNumber(certificate.start_date);
  // A quantidade registrada limita o afastamento a partir da data inicial.
  const end = Math.min(dateNumber(certificate.end_date), start + Number(certificate.days || 0) - 1);
  return Math.max(0, Math.min(end, dateNumber(period.end_date))
    - Math.max(start, dateNumber(period.start_date)) + 1);
}

export function summarizeAttendance(
  period: AttendancePeriod,
  employee: AttendanceEmployee,
  {
    weeklyMinutes, occurrences, certificates, timeRecords, debits, manual, holidays,
  }: {
    weeklyMinutes?: number | undefined;
    occurrences: AttendanceOccurrence[];
    certificates: AttendanceCertificate[];
    timeRecords: TimeRecord[];
    debits: { minutes: number | null }[];
    manual?: AttendanceOverride;
    holidays: ReadonlySet<string>;
  },
) {
  const daily = dailyMinutesForPeriod(period, weeklyMinutes);
  let absenceDays = 0;
  let absence = 0;
  let ownAllowances = 0;
  let declarations = 0;
  let daysOff = 0;

  for (const row of occurrences) {
    const code = String(row.occurrence_types?.code ?? "").toLowerCase();
    const unit = row.unit ?? "dias";
    const minutes = occurrenceMinutes(row.quantity, unit, daily);

    if (absenceCodes.has(code)) {
      absence += minutes;
      absenceDays += unit.toLowerCase().startsWith("dia") ? Number(row.quantity || 0) : minutes / daily;
    } else if (code === "declaracao_horas" || code === "declaracao") {
      declarations += minutes;
    }

    if (code === "abono" || code === "folga_abonada") ownAllowances += minutes;
    if (code === "folga_abonada" || code === "folga_descontada" || code === "folga") daysOff += minutes;
  }

  let certificateDays = 0;
  let certificateMinutes = 0;
  let debit = 0;
  let expected = 0;
  let worked: number | undefined;

  if (manual) {
    absenceDays = Number(manual.absence_quantity || 0);
    absence = Math.round(absenceDays * daily);
    ownAllowances = Number(manual.allowance_minutes || 0);
    declarations = Number(manual.declaration_minutes ?? declarations);
    certificateMinutes = Number(manual.certificate_minutes || 0);
    certificateDays = certificateMinutes / daily;
    debit = Math.abs(Number(manual.debit_minutes || 0));
    expected = Number(manual.expected_minutes || 0);
    worked = Number(manual.worked_minutes || 0);
  } else {
    for (const row of certificates) {
      const days = certificateDaysInPeriod(row, period);
      certificateDays += days;
      certificateMinutes += Math.round(days * daily);
    }
    for (const row of timeRecords) {
      expected += Number(row.expected_minutes || 0);
      if (row.worked_minutes != null) worked = (worked ?? 0) + Number(row.worked_minutes);
    }
    if (period.weekly_minutes != null || expected <= 0) {
      const start = employee.hireDate && employee.hireDate > period.start_date ? employee.hireDate : period.start_date;
      const end = employee.terminationDate && employee.terminationDate < period.end_date ? employee.terminationDate : period.end_date;
      expected = Math.round(countWorkingWeekdays(start, end, holidays) * daily);
    }
    debit = debits.reduce((sum, row) => sum + Math.abs(Number(row.minutes || 0)), 0);
  }

  const allowances = ownAllowances + declarations + certificateMinutes;
  const lost = absence + allowances + debit;
  return {
    absenceDays, absence, allowances, declarations, certificateDays, certificateMinutes,
    daysOff, daysOffDays: daysOff / daily, debit, expected, lost,
    worked: worked ?? Math.max(0, expected - lost),
  };
}

export function absenteeismRate(expectedMinutes: number, lostMinutes: number) {
  return expectedMinutes > 0 ? lostMinutes / expectedMinutes * 100 : 0;
}

export function formatPercentage(value: number) {
  return value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";
}

export function groupBy<T>(rows: T[], keyOf: (row: T) => string) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}
