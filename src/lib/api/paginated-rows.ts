export async function fetchAllRows(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: { message: string; code?: string } | null }>,
) {
  const pageSize = 500;
  const rows: any[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await fetchPage(offset, offset + pageSize - 1);
    if (error) return { data: [], error };
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) return { data: rows, error: null };
  }
}
