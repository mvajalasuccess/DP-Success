import type { Composition, CreditRow, CreditType } from "./dp-model";

type Credit = Pick<CreditRow, "minutes" | "launch_type"> &
  Partial<Pick<CreditRow, "notes" | "launch_group_id" | "employee_id" | "period_id" | "reference_date">>;

function pdfGroup(row: Credit) {
  const marker = row.notes?.match(/\[PDF_IMPORT:[^\]]+\]/i)?.[0];
  const key = row.launch_group_id || marker;
  return key ? [row.employee_id, row.period_id, row.reference_date, key].join(":") : "";
}

function isPdfBaseCredit(row: Credit) {
  return row.launch_type === "HE_60" &&
    row.notes?.toLowerCase().includes("crédito total do período");
}

/** O parser já separa o crédito-base da parcela noturna antes da gravação.
 * Não subtrair o noturno novamente; apenas classificar registros legados.
 */
export function reconcilePdfCredits<T extends Credit>(credits: T[]): T[] {
  const pdfGroups = new Set(credits.filter(isPdfBaseCredit).map(pdfGroup).filter(Boolean));
  return credits.map(row =>
    row.launch_type === "ADICIONAL_NOTURNO" && pdfGroups.has(pdfGroup(row))
      ? { ...row, launch_type: "HE_60_NOTURNO" as CreditType }
      : row
  );
}

export function overtimeMinutes(composition: Composition) {
  return composition.HE_60 + composition.HE_60_NOTURNO + composition.HE_100 +
    composition.HE_100_NOTURNO + composition.ADICIONAL_NOTURNO;
}

/** Crédito que integra o saldo, segundo a regra vigente na competência. */
export function bankCreditMinutes(composition: Composition, endDate: string, includeJulyException = false) {
  const includeNightOvertime = includeJulyException || endDate >= "2026-08-20";
  const includeStandaloneNight = endDate < "2026-10-20";
  return composition.HE_60 + composition.HE_100 + composition.HE_100_NOTURNO +
    (includeNightOvertime ? composition.HE_60_NOTURNO : 0) +
    (includeStandaloneNight ? composition.ADICIONAL_NOTURNO : 0);
}

export function splitPayableOvertime(
  composition: Pick<Composition, "HE_60_NOTURNO" | "HE_100" | "HE_100_NOTURNO" | "ADICIONAL_NOTURNO">,
  target: number,
) {
  const payable = Math.max(0, target);
  const nightOvertime = Math.max(0, composition.HE_60_NOTURNO);
  const standaloneNight = Math.max(0, composition.ADICIONAL_NOTURNO);
  const he60Night = Math.min(nightOvertime, payable);
  const night = nightOvertime > 0 ? 0 : Math.min(standaloneNight, payable);
  const he100 = Math.min(Math.max(0, composition.HE_100 + composition.HE_100_NOTURNO), payable - he60Night - night);
  return { he60: payable - he60Night - he100 - night, he60Night, he100, night };
}
