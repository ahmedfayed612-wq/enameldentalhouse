export type AppointmentStatus =
  | "booked"
  | "confirmed"
  | "arrived"
  | "waiting"
  | "in_treatment"
  | "completed"
  | "cancelled"
  | "no_show";

/** Forward transitions allowed from each status (plus cancelled/no_show handled separately). */
export const NEXT_STATUS: Partial<Record<AppointmentStatus, AppointmentStatus>> = {
  booked: "confirmed",
  confirmed: "arrived",
  arrived: "waiting",
  waiting: "in_treatment",
  in_treatment: "completed",
};

export const STATUS_META: Record<
  AppointmentStatus,
  { label: string; labelAr: string; cls: string }
> = {
  booked: { label: "Booked", labelAr: "محجوز", cls: "bg-secondary text-deep" },
  confirmed: { label: "Confirmed", labelAr: "مؤكد", cls: "bg-primary-soft text-deep" },
  arrived: { label: "Arrived", labelAr: "وصل", cls: "bg-primary/20 text-deep" },
  waiting: { label: "Waiting", labelAr: "في الانتظار", cls: "bg-amber-100 text-amber-800" },
  in_treatment: {
    label: "In treatment",
    labelAr: "في الكشف",
    cls: "bg-deep text-deep-foreground",
  },
  completed: { label: "Completed", labelAr: "تم", cls: "bg-mint text-deep" },
  cancelled: {
    label: "Cancelled",
    labelAr: "ملغي",
    cls: "bg-muted text-muted-foreground line-through",
  },
  no_show: { label: "No-show", labelAr: "لم يحضر", cls: "bg-destructive/10 text-destructive" },
};

/** Status label in the current UI language. */
export function statusLabel(status: AppointmentStatus, lang: "ar" | "en") {
  const meta = STATUS_META[status];
  return lang === "ar" ? meta.labelAr : meta.label;
}

const TZ = "Africa/Cairo";

export function cairoParts(iso: string) {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    weekday: "short",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    ymd: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour") === "24" ? "00" : get("hour")}:${get("minute")}`,
    weekday: get("weekday"),
  };
}

export function fmtTime(iso: string) {
  return cairoParts(iso).time;
}

/** "14:30" -> "2:30 PM" (en) or "٢:٣٠ م" (ar). */
export function fmtSlot12(hhmm: string, lang: "ar" | "en" = "en") {
  const [hStr, mStr] = hhmm.split(":");
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr ?? "0", 10);
  if (Number.isNaN(h)) return hhmm;
  if (lang === "ar") {
    return new Intl.DateTimeFormat("ar-EG", {
      timeZone: "UTC",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(Date.UTC(2000, 0, 1, h, Number.isNaN(m) ? 0 : m)));
  }
  const period = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

/** ISO timestamp -> "2:30 PM" / "٢:٣٠ م" (Africa/Cairo) */
export function fmtTime12(iso: string, lang: "ar" | "en" = "en") {
  return fmtSlot12(cairoParts(iso).time, lang);
}

export function addDaysYmd(ymdStr: string, days: number) {
  const d = new Date(`${ymdStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function todayYmd() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}
