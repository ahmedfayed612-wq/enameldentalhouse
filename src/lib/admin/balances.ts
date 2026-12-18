import { supabase } from "@/lib/supabase";

/** An invoice that still has money owed on it (not void, paid < total). */
export type OpenInvoice = {
  id: string;
  patient_id: string;
  invoice_no: number;
  total: number;
  amount_paid: number;
  remaining: number;
  issued_at: string;
};

/** Amount still owed on an invoice (never negative). */
export function invoiceRemaining(inv: { total: number; amount_paid: number; status?: string }) {
  if (inv.status === "void") return 0;
  return Math.max(0, Number(inv.total) - Number(inv.amount_paid));
}

/**
 * Open (unpaid / partially paid) invoices for the given patients.
 * Read-only; relies on the invoices_read RLS policy (any active staff).
 */
export async function fetchOpenInvoices(patientIds: string[]): Promise<OpenInvoice[]> {
  const ids = [...new Set(patientIds.filter(Boolean))];
  if (!supabase || ids.length === 0) return [];
  const out: OpenInvoice[] = [];
  // Chunk to keep the `in (...)` filter URL short.
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from("invoices")
      .select("id, patient_id, invoice_no, total, amount_paid, status, issued_at")
      .in("patient_id", ids.slice(i, i + 100))
      .in("status", ["draft", "sent", "partial"])
      .order("issued_at", { ascending: true });
    if (error || !data) continue;
    for (const r of data as (Omit<OpenInvoice, "remaining"> & { status: string })[]) {
      const remaining = invoiceRemaining(r);
      if (remaining > 0) out.push({ ...r, remaining });
    }
  }
  return out;
}

/** Total still owed per patient id. Patients with nothing owed are absent. */
export async function fetchBalances(patientIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  for (const inv of await fetchOpenInvoices(patientIds)) {
    map.set(inv.patient_id, (map.get(inv.patient_id) ?? 0) + inv.remaining);
  }
  return map;
}
