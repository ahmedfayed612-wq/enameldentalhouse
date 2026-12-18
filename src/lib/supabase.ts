import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Longest a single request may take before it is cancelled. */
const REQUEST_TIMEOUT_MS = 20_000;

/**
 * fetch with a time limit. Safari can leave a request unanswered forever (for
 * example a login refresh started just before the tab was suspended); since
 * every Supabase call waits for an in-flight login refresh, one such request
 * used to freeze the whole dashboard ("جاري الحفظ…" never ending). With a
 * time limit it fails instead, and the next call starts fresh.
 */
const fetchWithTimeout: typeof fetch = (input, init) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const outer = init?.signal;
  if (outer) {
    if (outer.aborted) controller.abort();
    else outer.addEventListener("abort", () => controller.abort(), { once: true });
  }
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
};

/**
 * Browser Supabase client. Returns null when env vars are not configured so the
 * public site keeps working before the backend is provisioned.
 * All data access is enforced by Postgres RLS — the anon key is safe to expose.
 */
export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey, { global: { fetch: fetchWithTimeout } }) : null;

export const isSupabaseConfigured = supabase !== null;
