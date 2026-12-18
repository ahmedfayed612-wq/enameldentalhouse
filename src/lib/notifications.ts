/** System (OS / browser) notifications for the admin dashboard.
 *
 * Every device signed in to the dashboard watches for appointment changes
 * (see components/admin/LiveNotifications.tsx) and calls
 * showBrowserNotification(). Notifications are shown through the admin
 * service worker when available (required on Android Chrome and installed
 * home-screen apps) and fall back to the plain Notification constructor.
 */

export type BrowserNotificationOpts = {
  title: string;
  body?: string;
  icon?: string;
  tag?: string;
  /** Page to open when the notification is clicked. */
  url?: string;
};

const MUTE_KEY = "enamel-admin-notify-muted";
const SW_URL = "/admin-sw.js";

export function notificationsSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  return notificationsSupported() ? Notification.permission : "unsupported";
}

/** Per-device on/off switch (the browser permission is separate). */
export function notificationsMuted() {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(MUTE_KEY) === "1";
}

export function setNotificationsMuted(muted: boolean) {
  if (typeof window === "undefined") return;
  if (muted) localStorage.setItem(MUTE_KEY, "1");
  else localStorage.removeItem(MUTE_KEY);
}

/** Must be called from a user gesture (click) on Safari / iOS. */
export async function requestNotificationPermission(): Promise<
  NotificationPermission | "unsupported"
> {
  if (!notificationsSupported()) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

let swPromise: Promise<ServiceWorkerRegistration | null> | null = null;

/** Register the notification-only service worker once. Never throws. */
export function registerAdminServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return Promise.resolve(null);
  }
  if (!swPromise) {
    swPromise = navigator.serviceWorker
      .register(SW_URL, { scope: "/", updateViaCache: "none" })
      .then(() => navigator.serviceWorker.ready)
      .catch(() => null);
  }
  return swPromise;
}

/** Show a notification if permitted and not muted on this device.
 * Resolves to whether the notification was actually shown. */
export async function showBrowserNotification(opts: BrowserNotificationOpts): Promise<boolean> {
  if (!notificationsSupported() || notificationsMuted()) return false;
  if (Notification.permission !== "granted") return false;

  const options: NotificationOptions = {
    body: opts.body ?? "",
    icon: opts.icon ?? "/favicon.ico",
    tag: opts.tag,
    lang: "ar",
    dir: "auto",
    data: { url: opts.url ?? "/admin/appointments" },
  };

  try {
    const reg = await Promise.race([
      registerAdminServiceWorker(),
      new Promise<null>((r) => setTimeout(() => r(null), 3000)),
    ]);
    if (reg) {
      await reg.showNotification(opts.title, options);
      return true;
    }
  } catch {
    // fall through to the constructor
  }
  try {
    const n = new Notification(opts.title, options);
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

/* ---- Changes made from this tab (skip notifying the person who made them) ---- */

const localChanges = new Map<string, number>();

/** Remember that this tab just created/updated an appointment. */
export function markLocalChange(appointmentId: string) {
  localChanges.set(appointmentId, Date.now());
  // The server also pushes this change to every device, this one included.
  if (pushActiveOnThisDevice()) closeOwnChangeNotifications(appointmentId);
}

export function isRecentLocalChange(appointmentId: string) {
  const at = localChanges.get(appointmentId);
  if (!at) return false;
  if (Date.now() - at > 2 * 60 * 1000) {
    localChanges.delete(appointmentId);
    return false;
  }
  return true;
}

/* ---- Web Push: notifications while the dashboard is closed ---- */

const PUSH_FLAG = "enamel-admin-push";

export function pushSupported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    notificationsSupported()
  );
}

/** True when this device receives server pushes (so the open page should not
 * also show its own system notification for the same event). */
export function pushActiveOnThisDevice() {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(PUSH_FLAG) === "1";
}

let publicKeyPromise: Promise<string | null> | null = null;

/** The push service's public key, served by the appointment-push function. */
function fetchPushPublicKey(): Promise<string | null> {
  const base = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  if (!base) return Promise.resolve(null);
  if (!publicKeyPromise) {
    publicKeyPromise = fetch(`${base.replace(/\/$/, "")}/functions/v1/appointment-push`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { publicKey?: string } | null) => j?.publicKey ?? null)
      .catch(() => null)
      .then((k) => {
        if (!k) publicKeyPromise = null; // retry next time
        return k;
      });
  }
  return publicKeyPromise;
}

function urlBase64ToUint8Array(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function b64url(buf: ArrayBuffer | null) {
  if (!buf) return "";
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Subscribe this device to Web Push and register it for the signed-in user.
 * Needs notification permission already granted. Never throws.
 */
export async function enablePush(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  try {
    const [{ supabase }, VAPID_PUBLIC_KEY] = await Promise.all([
      import("@/lib/supabase"),
      fetchPushPublicKey(),
    ]);
    if (!supabase || !VAPID_PUBLIC_KEY) return false;
    const reg = await registerAdminServiceWorker();
    if (!reg) return false;
    const key = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
    let sub = await reg.pushManager.getSubscription();
    // A subscription made with a different key can't receive our pushes.
    const current = sub?.options.applicationServerKey;
    if (sub && current && b64url(current) !== VAPID_PUBLIC_KEY) {
      await sub.unsubscribe();
      sub = null;
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    }
    const { error } = await supabase.rpc("register_push_subscription", {
      p_endpoint: sub.endpoint,
      p_p256dh: b64url(sub.getKey("p256dh")),
      p_auth: b64url(sub.getKey("auth")),
      p_user_agent: navigator.userAgent,
    });
    if (error) {
      localStorage.removeItem(PUSH_FLAG);
      return false;
    }
    localStorage.setItem(PUSH_FLAG, "1");
    return true;
  } catch {
    localStorage.removeItem(PUSH_FLAG);
    return false;
  }
}

/** Stop pushes to this device (turned off, or signing out). Never throws. */
export async function disablePush(): Promise<void> {
  if (typeof window !== "undefined") localStorage.removeItem(PUSH_FLAG);
  if (!pushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    const { supabase } = await import("@/lib/supabase");
    if (supabase) {
      await supabase.rpc("unregister_push_subscription", { p_endpoint: sub.endpoint });
    }
    await sub.unsubscribe();
  } catch {
    // ignore
  }
}

/** Close system notifications this device got for its own change. */
export function closeOwnChangeNotifications(appointmentId: string) {
  if (!pushSupported()) return;
  const close = async () => {
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const list = (await reg?.getNotifications()) ?? [];
      for (const n of list) if (n.tag?.startsWith(`appt-${appointmentId}-`)) n.close();
    } catch {
      // ignore
    }
  };
  for (const ms of [3000, 8000, 15000]) setTimeout(close, ms);
}
