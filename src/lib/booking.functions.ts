import { supabase } from "./supabase";

// These helpers run entirely in the browser against Supabase. The database
// functions `get_day_slots` and `book_appointment` are SECURITY DEFINER and
// grant EXECUTE to anon, so the public anon key can call them safely (all
// validation and conflict checks happen inside Postgres). This keeps the app a
// pure static site, deployable on any static host (including Hostinger).

export type DaySlotsResult = { ok: boolean; slots: string[]; error?: string };

/** Public: available "HH:MM" clinic-local slots for a YYYY-MM-DD date. */
export async function getDaySlots({
  data,
}: {
  data: { date: string };
}): Promise<DaySlotsResult> {
  if (!supabase) return { ok: false, slots: [], error: "unconfigured" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date)) {
    return { ok: false, slots: [], error: "bad_date" };
  }
  const { data: rows, error } = await supabase.rpc("get_day_slots", { p_date: data.date });
  if (error) {
    console.error("get_day_slots failed", error);
    return { ok: false, slots: [], error: "fetch_failed" };
  }
  const slots = ((rows ?? []) as Array<{ slot?: string }>)
    .map((r) => String(r.slot ?? "").slice(0, 5))
    .filter(Boolean);
  return { ok: true, slots };
}

export type BookingPayload = {
  name: string;
  phone: string;
  service: string; // service code, e.g. 'checkup'
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  notes?: string;
};

export type BookingResult = { ok: boolean; error?: string; appointmentId?: string };

/** Public: create a web booking. All validation/conflict checks are in the DB function. */
export async function submitBooking({
  data,
}: {
  data: BookingPayload;
}): Promise<BookingResult> {
  if (!supabase) return { ok: false, error: "unconfigured" };

  const { data: res, error } = await supabase.rpc("book_appointment", {
    p_name: data.name,
    p_phone: data.phone,
    p_service_code: data.service,
    p_date: data.date,
    p_time: data.time,
    p_notes: data.notes ?? null,
  });
  if (error) {
    console.error("book_appointment failed", error);
    return { ok: false, error: "server_error" };
  }
  const r = res as { ok?: boolean; error?: string; appointment_id?: string } | null;
  if (!r?.ok) return { ok: false, error: r?.error ?? "unknown" };
  return { ok: true, appointmentId: r.appointment_id };
}
