import { fetchAllRows } from "@/lib/api/paginated-rows";
import { supabase } from "@/integrations/supabase/client";

export const pjContractAmounts = () => supabase.from("pj_contract_amounts");

export function parseMonthlyContractAmount(value: string) {
  const input = value.trim();
  if (!input) return { valid: true, amount: null };
  if (!/^\d{1,10}(?:[,.]\d{1,2})?$/.test(input)) return { valid: false, amount: null };
  return { valid: true, amount: Number(input.replace(",", ".")) };
}

export type PjRosterRow = {
  id: string;
  full_name: string;
  company_id: string | null;
  start_date: string;
  end_date: string | null;
  birth_date: string | null;
  gender?: string | null;
  status: string;
};

export function isPjActive(row: PjRosterRow, today: string) {
  return row.status === "ativo" && row.start_date <= today && (!row.end_date || row.end_date >= today);
}

export function pjAge(birthDate: string | null, today: string) {
  if (!birthDate || birthDate > today) return null;
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4)) -
    Number(today.slice(5) < birthDate.slice(5));
  return Number.isFinite(years) && years >= 0 && years < 120 ? years : null;
}

async function fetchPjRoster(today: string) {
  const columns = "id,full_name,company_id,start_date,end_date,birth_date,status";
  const roster = await fetchAllRows((from, to) => supabase.from("pj_people")
    .select(`${columns},gender`).lte("start_date", today).order("id").range(from, to));
  if (roster.error?.code === "42703" || roster.error?.code === "PGRST204") {
    const fallback = await fetchAllRows((from, to) => supabase.from("pj_people")
      .select(columns).lte("start_date", today).order("id").range(from, to));
    return { ...fallback, genderUnavailable: true };
  }
  return { ...roster, genderUnavailable: false };
}

export async function fetchPjKpiPeople(today: string, includeValues: boolean) {
  const [roster, contracts] = await Promise.all([
    fetchPjRoster(today),
    includeValues
      ? fetchAllRows((from, to) => pjContractAmounts().select("person_id,monthly_amount").order("person_id").range(from, to))
      : { data: [], error: null },
  ]);

  if (roster.error) throw roster.error;

  const amounts = new Map<string, number>();
  for (const row of contracts.data ?? []) {
    if (row.monthly_amount == null) continue;
    const amount = Number(row.monthly_amount);
    if (Number.isFinite(amount) && amount >= 0) amounts.set(row.person_id, amount);
  }

  const people = roster.data.map((row: PjRosterRow) => ({
    id: `pj:${row.id}`,
    name: `${row.full_name} (PJ)`,
    companyId: row.company_id,
    department: "PJ sem setor",
    hireDate: row.start_date,
    terminationDate: row.end_date && row.end_date < today ? row.end_date : null,
    birthDate: row.birth_date,
    gender: row.gender ?? null,
    pensionAmount: 0,
    salary: amounts.get(row.id) ?? null,
    active: isPjActive(row, today),
    isPj: true as const,
  }));

  return { people, valuesUnavailable: Boolean(contracts.error), genderUnavailable: roster.genderUnavailable };
}
