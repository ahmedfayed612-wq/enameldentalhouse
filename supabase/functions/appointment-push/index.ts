// Enamel Dental House — deliver appointment push notifications.
//
// POST { event_id } — called by the `appointments_queue_push` trigger
// (migration 0007). The event itself is read from the database, so a caller
// can only ever make an already-queued, not-yet-sent event go out once; this is
// why it is deployed without JWT checks:
//   supabase functions deploy appointment-push --no-verify-jwt
//
// GET — returns { publicKey } so dashboards can subscribe.
//
// The Web Push (VAPID) key pair is created on first use and stored in
// public.push_vapid (migration 0008; service role only), so no private key is
// ever copied by hand. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided
// by Supabase. Optional secret: VAPID_SUBJECT (https:// or mailto: contact).

import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

type Kind = "new" | "cancelled" | "arrived" | "rescheduled";

const TITLES: Record<Kind, string> = {
  new: "حجز جديد",
  cancelled: "تم إلغاء موعد",
  arrived: "وصل مريض",
  rescheduled: "تم تعديل موعد",
};

const MAX_AGE_MS = 15 * 60 * 1000; // don't announce stale events

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });

type Sb = ReturnType<typeof createClient>;

function b64url(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** P-256 key pair in the base64url format web-push expects. */
async function generateVapidKeys() {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ]);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  return { publicKey: b64url(raw), privateKey: jwk.d as string };
}

/** Read the stored key pair, creating it the first time. */
async function getVapidKeys(sb: Sb) {
  const read = async () => {
    const { data } = await sb
      .from("push_vapid")
      .select("public_key, private_key")
      .eq("id", 1)
      .maybeSingle();
    const row = data as { public_key: string; private_key: string } | null;
    return row ? { publicKey: row.public_key, privateKey: row.private_key } : null;
  };
  const existing = await read();
  if (existing) return existing;
  const fresh = await generateVapidKeys();
  // If two calls race, the first insert wins and both read the same pair.
  await sb
    .from("push_vapid")
    .upsert(
      { id: 1, public_key: fresh.publicKey, private_key: fresh.privateKey },
      { onConflict: "id", ignoreDuplicates: true },
    );
  return await read();
}

function whenAr(iso: string) {
  const d = new Date(iso);
  const date = d.toLocaleDateString("ar-EG", {
    timeZone: "Africa/Cairo",
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const time = d.toLocaleTimeString("ar-EG", {
    timeZone: "Africa/Cairo",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${date} · ${time}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST" && req.method !== "GET") return json({ error: "method" }, 405);

  const sb = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const keys = await getVapidKeys(sb);
  if (!keys) return json({ error: "vapid_unavailable" }, 500);
  if (req.method === "GET") return json({ publicKey: keys.publicKey });

  webpush.setVapidDetails(
    Deno.env.get("VAPID_SUBJECT") || "https://enameldentalhouse.com",
    keys.publicKey,
    keys.privateKey,
  );

  let eventId: number | null = null;
  try {
    const body = await req.json();
    eventId = Number(body?.event_id) || null;
  } catch {
    // fall through: also sweeps any unsent recent events
  }

  // Claim the requested event plus any recent unsent ones (catch-up), atomically,
  // so each event is delivered at most once even if called concurrently.
  const since = new Date(Date.now() - MAX_AGE_MS).toISOString();
  const { data: claimed, error: claimErr } = await sb
    .from("appointment_push_events")
    .update({ sent_at: new Date().toISOString() })
    .is("sent_at", null)
    .gte("created_at", since)
    .select("id, appointment_id, kind");
  if (claimErr) return json({ error: "claim_failed" }, 500);
  const events = ((claimed ?? []) as { id: number; appointment_id: string; kind: Kind }[]).sort(
    (a, b) => a.id - b.id,
  );
  if (events.length === 0) return json({ ok: true, sent: 0, event_id: eventId });

  const { data: subs } = await sb
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth, profiles!inner(active)")
    .eq("profiles.active", true);
  const subscriptions = (subs ?? []) as {
    id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
  }[];
  if (subscriptions.length === 0) return json({ ok: true, sent: 0, devices: 0 });

  let sent = 0;
  const gone = new Set<string>();
  const used = new Set<string>();

  for (const ev of events) {
    const { data: appt } = await sb
      .from("appointments")
      .select("id, starts_at, source, patients(full_name), services(name_en, name_ar)")
      .eq("id", ev.appointment_id)
      .maybeSingle();
    if (!appt) continue;
    const a = appt as unknown as {
      id: string;
      starts_at: string;
      source: string;
      patients: { full_name: string } | null;
      services: { name_en: string; name_ar: string | null } | null;
    };

    const title = ev.kind === "new" && a.source === "web" ? "حجز جديد من الموقع" : TITLES[ev.kind];
    const service = a.services ? (a.services.name_ar ?? a.services.name_en) : "";
    const body = [a.patients?.full_name ?? "مريض", service, whenAr(a.starts_at)]
      .filter(Boolean)
      .join(" · ");
    const payload = JSON.stringify({
      title,
      body,
      // Same tag as the in-page notifier, so a device never shows it twice.
      tag: `appt-${a.id}-${ev.kind}`,
      url: ev.kind === "arrived" ? "/admin/waiting-room" : "/admin/appointments",
    });

    await Promise.all(
      subscriptions
        .filter((s) => !gone.has(s.id))
        .map(async (s) => {
          try {
            await webpush.sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              payload,
              { TTL: 60 * 60, urgency: "high" },
            );
            sent++;
            used.add(s.id);
          } catch (err) {
            const code = (err as { statusCode?: number }).statusCode;
            // 404/410: the device unsubscribed or the browser data was cleared.
            if (code === 404 || code === 410) gone.add(s.id);
            else console.error("push failed", code ?? err);
          }
        }),
    );
  }

  if (gone.size)
    await sb
      .from("push_subscriptions")
      .delete()
      .in("id", [...gone]);
  if (used.size) {
    await sb
      .from("push_subscriptions")
      .update({ last_used_at: new Date().toISOString() })
      .in("id", [...used]);
  }

  return json({ ok: true, events: events.length, sent, removed: gone.size });
});
