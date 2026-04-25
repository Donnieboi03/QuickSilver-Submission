/** pgvector literal for PostgREST / Supabase RPC. */
export function vectorToPgString(values: number[]): string {
  if (values.length === 0) return "[]";
  const parts = values.map((x) => (Number.isFinite(x) ? String(x) : "0"));
  return `[${parts.join(",")}]`;
}
