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
      .register(SW_URL, { scope: "/" })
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
