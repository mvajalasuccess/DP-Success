import { supabase } from "@/integrations/supabase/client";

type CertificateRow = { id: string; employee_id: string; start_date: string; end_date: string; days: number };

export async function fetchAttendanceCertificates(startDate: string, endDate: string): Promise<{
  data: CertificateRow[] | null;
  error: { message: string; code?: string } | null;
}> {
  const result = await (supabase as any).rpc("attendance_certificate_indicators", {
    range_start: startDate,
    range_end: endDate,
  });

  // Keep the existing read path available until the new database migration is applied.
  if (result.error?.code !== "PGRST202") return result;

  return supabase.from("medical_certificates")
    .select("id,employee_id,start_date,end_date,days")
    .lte("start_date", endDate)
    .gte("end_date", startDate);
}
