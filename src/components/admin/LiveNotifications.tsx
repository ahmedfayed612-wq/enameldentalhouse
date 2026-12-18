import { useEffect, useRef, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAdminAuth } from "@/lib/admin/auth";
import { useI18n } from "@/lib/i18n";
import { fmtTime12, type AppointmentStatus } from "@/lib/admin/appointments";
import { fmtIsoDate } from "@/lib/admin/format";
import {
  disablePush,
  enablePush,
  isRecentLocalChange,
  pushActiveOnThisDevice,
  notificationPermission,
  notificationsMuted,
  registerAdminServiceWorker,
  requestNotificationPermission,
  setNotificationsMuted,
  showBrowserNotification,
} from "@/lib/notifications";

type WatchedRow = {
  id: string;
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
  starts_at: string;
  status: AppointmentStatus;
  source: string;
  patients: { full_name: string } | null;
  services: { name_en: string; name_ar: string | null } | null;
};

type Kind = "new" | "cancelled" | "arrived" | "rescheduled";

const POLL_MS = 20_000;
const SAME_MOMENT_MS = 5_000;
const LOOKBACK_MS = 10 * 60 * 1000;
const FIELDS =
  "id, created_at, updated_at, confirmed_at, starts_at, status, source, patients(full_name), services(name_en, name_ar)";

/**
 * Watches the appointments table from every signed-in dashboard device and
 * shows a system notification (plus an in-app toast) for new bookings —
 * including bookings made on the public website — cancellations, reschedules
 * and patient arrivals.
 *
 * Changes are picked up instantly through Supabase Realtime when it is enabled
 * for the appointments table, and by a 20-second check otherwise. Reads go
 * through the signed-in user's JWT, so RLS still decides what is visible.
 */
export function LiveNotifications() {
  const { state } = useAdminAuth();
  const { lang } = useI18n();
  const langRef = useRef(lang);
  langRef.current = lang;

  const userId =
    state.status === "signed_in" && state.profile?.active ? state.session.user.id : null;

  useEffect(() => {
    if (!supabase || !userId) return;
    const sb = supabase;
    let stopped = false;
    // New bookings are found by created_at (always set by the database clock).
    let createdCursor: string | null = null;
    // Edits are found by updated_at, which the dashboard sets from the editing
    // device's clock; a look-back window absorbs small clock differences and
    // `seen` stops the same edit from being announced twice.
    let updatedCursor: string | null = null;
    let running = false;
    let again = false;
    const known = new Map<string, { status: AppointmentStatus; starts_at: string }>();
    const seen = new Map<string, string>(); // appointment id -> updated_at handled

    registerAdminServiceWorker();
    // Keep this device's push subscription registered for the signed-in user.
    if (notificationPermission() === "granted" && !notificationsMuted()) void enablePush();

    function remember(row: WatchedRow) {
      known.set(row.id, { status: row.status, starts_at: row.starts_at });
      seen.set(row.id, row.updated_at);
    }

    function classifyEdit(
      row: WatchedRow,
      prev: { status: AppointmentStatus; starts_at: string } | undefined,
    ): Kind | null {
      if (row.status === "cancelled" && prev?.status !== "cancelled") return "cancelled";
      if (row.status === "arrived" && prev?.status !== "arrived") return "arrived";
      if (prev) return prev.starts_at !== row.starts_at ? "rescheduled" : null;
      // No earlier snapshot: an edit to a still-upcoming appointment that is
      // not just a "confirm" click is treated as a reschedule/edit.
      const isConfirmClick =
        row.status === "confirmed" &&
        row.confirmed_at != null &&
        Math.abs(Date.parse(row.confirmed_at) - Date.parse(row.updated_at)) < SAME_MOMENT_MS;
      if ((row.status === "booked" || row.status === "confirmed") && !isConfirmClick) {
        return "rescheduled";
      }
      return null;
    }

    function announce(row: WatchedRow, kind: Kind) {
      const ar = langRef.current === "ar";
      const l = langRef.current;
      const titles: Record<Kind, string> = ar
        ? {
            new: row.source === "web" ? "حجز جديد من الموقع" : "حجز جديد",
            cancelled: "تم إلغاء موعد",
            arrived: "وصل مريض",
            rescheduled: "تم تعديل موعد",
          }
        : {
            new: row.source === "web" ? "New website booking" : "New appointment",
            cancelled: "Appointment cancelled",
            arrived: "Patient arrived",
            rescheduled: "Appointment updated",
          };
      const patient = row.patients?.full_name ?? (ar ? "مريض" : "Patient");
      const service = row.services
        ? ar
          ? (row.services.name_ar ?? row.services.name_en)
          : row.services.name_en
        : "";
      const when = `${fmtIsoDate(row.starts_at, l, {
        weekday: "long",
        day: "numeric",
        month: "long",
      })} · ${fmtTime12(row.starts_at, l)}`;
      const body = [patient, service, when].filter(Boolean).join(" · ");
      const title = titles[kind];

      toast(title, { description: body });
      // With push on, the server already sends this device the same notification.
      if (pushActiveOnThisDevice()) return;
      void showBrowserNotification({
        title,
        body,
        tag: `appt-${row.id}-${kind}`,
        url: kind === "arrived" ? "/admin/waiting-room" : "/admin/appointments",
      });
    }

    const lookbackFrom = () =>
      new Date(Date.parse(updatedCursor ?? new Date().toISOString()) - LOOKBACK_MS).toISOString();

    async function latest(column: "created_at" | "updated_at") {
      const { data } = await sb
        .from("appointments")
        .select(column)
        .order(column, { ascending: false })
        .limit(1);
      return (data as Record<string, string>[] | null)?.[0]?.[column] ?? new Date().toISOString();
    }

    async function init() {
      [createdCursor, updatedCursor] = await Promise.all([
        latest("created_at"),
        latest("updated_at"),
      ]);
      // Prime with recent edits so they are not announced as news.
      const { data } = await sb
        .from("appointments")
        .select(FIELDS)
        .gt("updated_at", lookbackFrom())
        .limit(500);
      for (const row of (data as unknown as WatchedRow[] | null) ?? []) remember(row);
    }

    async function check() {
      if (stopped || !createdCursor || !updatedCursor) return;
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        // 1) New bookings (website or dashboard).
        const created = await sb
          .from("appointments")
          .select(FIELDS)
          .gt("created_at", createdCursor)
          .order("created_at", { ascending: true })
          .limit(50);
        for (const row of (created.data as unknown as WatchedRow[] | null) ?? []) {
          if (stopped) return;
          createdCursor = row.created_at;
          const already = seen.has(row.id);
          remember(row);
          if (!already && !isRecentLocalChange(row.id)) announce(row, "new");
        }

        // 2) Edits: cancellations, arrivals, reschedules.
        const updated = await sb
          .from("appointments")
          .select(FIELDS)
          .gt("updated_at", lookbackFrom())
          .order("updated_at", { ascending: true })
          .limit(200);
        for (const row of (updated.data as unknown as WatchedRow[] | null) ?? []) {
          if (stopped) return;
          if (Date.parse(row.updated_at) > Date.parse(updatedCursor)) {
            updatedCursor = row.updated_at;
          }
          if (seen.get(row.id) === row.updated_at) continue;
          const prev = known.get(row.id);
          const wasSeen = seen.has(row.id);
          remember(row);
          const justCreated =
            Math.abs(Date.parse(row.updated_at) - Date.parse(row.created_at)) < SAME_MOMENT_MS;
          if ((!wasSeen && justCreated) || isRecentLocalChange(row.id)) continue;
          const kind = classifyEdit(row, prev);
          if (kind) announce(row, kind);
        }
      } catch {
        // Network hiccup: try again on the next tick.
      } finally {
        running = false;
        if (again && !stopped) {
          again = false;
          void check();
        }
      }
    }

    const ready = init();
    const timer = setInterval(() => void check(), POLL_MS);
    const onWake = () => {
      if (document.visibilityState === "visible") void ready.then(check);
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);

    // Instant path (works once Realtime is enabled for public.appointments).
    const channel = sb
      .channel(`admin-appointments-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "appointments" }, () => {
        void ready.then(check);
      })
      .subscribe();

    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      void sb.removeChannel(channel);
    };
  }, [userId]);

  return null;
}

/** Header button to turn system notifications on/off for this device. */
export function NotificationBell() {
  const { tr } = useI18n();
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setPerm(notificationPermission());
    setMuted(notificationsMuted());
  }, []);

  const on = perm === "granted" && !muted;

  async function onClick() {
    if (perm === "unsupported") {
      toast(tr("Notifications aren't supported here", "الإشعارات غير مدعومة في هذا المتصفح"), {
        description: tr(
          "On iPhone/iPad, add the dashboard to the Home Screen (Share → Add to Home Screen), open it from there, then tap the bell again.",
          "على الآيفون/الآيباد: أضف لوحة التحكم إلى الشاشة الرئيسية (مشاركة ← إضافة إلى الشاشة الرئيسية)، وافتحها من هناك ثم اضغط على الجرس مرة أخرى.",
        ),
      });
      return;
    }
    if (perm === "denied") {
      toast(tr("Notifications are blocked", "الإشعارات محظورة"), {
        description: tr(
          "Allow notifications for this site in your browser settings, then reload the page.",
          "اسمح بالإشعارات لهذا الموقع من إعدادات المتصفح، ثم أعد تحميل الصفحة.",
        ),
      });
      return;
    }
    if (on) {
      setNotificationsMuted(true);
      setMuted(true);
      void disablePush();
      toast(tr("Notifications turned off on this device", "تم إيقاف الإشعارات على هذا الجهاز"));
      return;
    }
    const result = await requestNotificationPermission();
    setPerm(result);
    if (result === "granted") {
      setNotificationsMuted(false);
      setMuted(false);
      await registerAdminServiceWorker();
      const push = await enablePush();
      await showBrowserNotification({
        title: tr("Notifications are on", "تم تفعيل الإشعارات"),
        body: push
          ? tr(
              "This device will be notified about new bookings and changes, even when the dashboard is closed.",
              "سيصلك على هذا الجهاز إشعار بالحجوزات الجديدة والتعديلات، حتى لو كانت لوحة التحكم مغلقة.",
            )
          : tr(
              "This device will be notified about new bookings and changes while the dashboard is open.",
              "سيصلك على هذا الجهاز إشعار بالحجوزات الجديدة والتعديلات طالما لوحة التحكم مفتوحة.",
            ),
        tag: "notify-enabled",
      });
    } else if (result === "denied") {
      toast(tr("Notifications are blocked", "الإشعارات محظورة"));
    }
  }

  const label = on
    ? tr("Notifications on", "الإشعارات مفعّلة")
    : tr("Enable notifications", "تفعيل الإشعارات");

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
        on
          ? "border-primary/40 bg-primary-soft text-deep"
          : "border-input text-muted-foreground hover:bg-muted"
      }`}
    >
      {on ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
