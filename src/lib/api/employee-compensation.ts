import { supabase } from "@/integrations/supabase/client";

export type EmployeeCompensation = {
  employee_id: string;
  salary: number | null;
};

/**
 * Remuneration is intentionally not part of the regular employee table grants.
 * The database function checks the administrator role before returning it.
 */
export async function fetchEmployeeCompensation(employeeId?: string): Promise<EmployeeCompensation[]> {
  const { data, error } = await (supabase as any).rpc("employee_compensation", {
    p_employee_id: employeeId ?? null,
  });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row: { employee_id: string; salary: number | string | null }) => ({
    employee_id: row.employee_id,
    salary: row.salary == null ? null : Number(row.salary),
  }));
}

export function compensationMap(rows: EmployeeCompensation[]) {
  return new Map(rows.map(row => [row.employee_id, row.salary]));
}
