import { supabase } from "@/integrations/supabase/client";

export type EmployeeCompensation = {
  employee_id: string;
  salary: number | null;
  pension_amount?: number;
};

/**
 * Remuneration is intentionally not part of the regular employee table grants.
 * The database checks the viewer's financial read permission.
 */
export async function fetchEmployeeCompensation(employeeId?: string, includePension = false): Promise<EmployeeCompensation[]> {
  const client = supabase as any;
  const args = { p_employee_id: employeeId ?? null };
  const [salary, pensions] = await Promise.all([
    client.rpc("employee_compensation", args),
    includePension ? client.rpc("employee_pensions", args) : Promise.resolve({data: [], error: null}),
  ]);
  if (salary.error) throw new Error(salary.error.message);
  if (pensions.error) throw new Error(pensions.error.message);
  const pensionByEmployee = new Map<string, number>((pensions.data ?? []).map(
    (row: { employee_id: string; pension_amount: number | string | null }) => [row.employee_id, Number(row.pension_amount ?? 0)],
  ));
  return (salary.data ?? []).map((row: { employee_id: string; salary: number | string | null }) => ({
    employee_id: row.employee_id,
    salary: row.salary == null ? null : Number(row.salary),
    pension_amount: pensionByEmployee.get(row.employee_id),
  }));
}

export function compensationMap(rows: EmployeeCompensation[]) {
  return new Map(rows.map(row => [row.employee_id, row.salary]));
}
