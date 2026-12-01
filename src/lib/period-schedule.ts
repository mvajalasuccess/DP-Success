const LEGACY_WEEKLY_MINUTES = 44 * 60;
const NEW_WEEKLY_MINUTES = 42 * 60;
const TRANSITION_DATE = "2026-12-16";

type PeriodSchedule = { weekly_minutes?: number | null };

export function spansScheduleTransition(startDate: string, endDate: string) {
  return startDate < TRANSITION_DATE && endDate >= TRANSITION_DATE;
}

export function defaultWeeklyMinutes(startDate: string) {
  return startDate >= TRANSITION_DATE ? NEW_WEEKLY_MINUTES : LEGACY_WEEKLY_MINUTES;
}

function weeklyMinutesForPeriod(period?: PeriodSchedule | null, employeeWeeklyMinutes?: number | null) {
  return period?.weekly_minutes ?? (employeeWeeklyMinutes && employeeWeeklyMinutes > 0
    ? employeeWeeklyMinutes
    : LEGACY_WEEKLY_MINUTES);
}

export function dailyMinutesForPeriod(period?: PeriodSchedule | null, employeeWeeklyMinutes?: number | null) {
  return weeklyMinutesForPeriod(period, employeeWeeklyMinutes) / 5;
}

export function overtimeDivisorForPeriod(period?: PeriodSchedule | null, employeeWeeklyMinutes?: number | null) {
  return weeklyMinutesForPeriod(period, employeeWeeklyMinutes) / 12;
}

export function standardPeriodRange(year: number, month: number) {
  if (year === 2026 && month === 12) return { start: "2026-11-21", end: "2026-12-15" };
  if (year === 2027 && month === 1) return { start: TRANSITION_DATE, end: "2027-01-20" };

  const isoDate = (date: Date) => date.toISOString().slice(0, 10);
  return {
    start: isoDate(new Date(Date.UTC(year, month - 2, 21))),
    end: isoDate(new Date(Date.UTC(year, month - 1, 20))),
  };
}

export function todayInSaoPaulo() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
}
