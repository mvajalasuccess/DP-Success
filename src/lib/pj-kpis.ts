import { supabase } from "@/integrations/supabase/client";

export const pjContractAmounts = () => (supabase as any).from("pj_contract_amounts");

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
  companies: { name: string } | null;
  activity: string | null;
  start_date: string;
  end_date: string | null;
  birth_date: string | null;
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

export function pjTenureYears(row: PjRosterRow, today: string) {
  const through = row.end_date && row.end_date < today ? row.end_date : today;
  return Math.max(0, (Date.parse(through) - Date.parse(row.start_date)) / (365.2425 * 86400000));
}
