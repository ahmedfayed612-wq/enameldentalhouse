import type { Lang } from "@/lib/translations";
import type { StaffRole } from "./types";

/** Intl locale for the dashboard. Arabic follows the public site (ar-EG). */
export function uiLocale(lang: Lang) {
  return lang === "ar" ? "ar-EG" : "en-GB";
}

/** Money in EGP as whole pounds: "EGP 1,250" (en) / "١٬٢٥٠ ج.م" (ar). */
export function fmtMoney(n: number | null | undefined, lang: Lang, decimals: 0 | 2 = 0) {
  const v = Number(n ?? 0);
  const num = v.toLocaleString(uiLocale(lang), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return lang === "ar" ? `${num} ج.م` : `EGP ${num}`;
}

/** Plain number in the UI language's digits. */
export function fmtNum(n: number, lang: Lang) {
  return n.toLocaleString(uiLocale(lang));
}

/** Format a "YYYY-MM-DD" calendar date (noon UTC avoids day shifts). */
export function fmtYmd(ymd: string, lang: Lang, opts: Intl.DateTimeFormatOptions = {}) {
  const d = new Date(`${ymd.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString(uiLocale(lang), { timeZone: "UTC", ...opts });
}

/** Format an ISO timestamp as a clinic-local (Africa/Cairo) date. */
export function fmtIsoDate(iso: string, lang: Lang, opts: Intl.DateTimeFormatOptions = {}) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(uiLocale(lang), { timeZone: "Africa/Cairo", ...opts });
}

/** Weekday names indexed 0=Sunday … 6=Saturday. */
export function weekdayNames(lang: Lang, style: "long" | "short" = "long") {
  if (lang === "ar") {
    // Short Arabic weekday names are the same as long ones; keep them explicit.
    return ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  }
  return style === "long"
    ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
}

const ROLE_LABELS_AR: Record<StaffRole, string> = {
  owner: "المالك",
  manager: "المدير",
  receptionist: "الاستقبال",
  dentist: "طبيب أسنان",
  accountant: "المحاسب",
};

const ROLE_LABELS_EN: Record<StaffRole, string> = {
  owner: "Owner",
  manager: "Manager",
  receptionist: "Receptionist",
  dentist: "Dentist",
  accountant: "Accountant",
};

export function roleLabel(role: StaffRole, lang: Lang) {
  return lang === "ar" ? ROLE_LABELS_AR[role] : ROLE_LABELS_EN[role];
}

export const EXPENSE_CATEGORIES: Record<string, { en: string; ar: string }> = {
  supplies: { en: "Supplies", ar: "مستلزمات" },
  lab: { en: "Lab", ar: "معمل" },
  rent: { en: "Rent", ar: "إيجار" },
  utilities: { en: "Utilities", ar: "مرافق (كهرباء ومياه)" },
  salaries: { en: "Salaries", ar: "مرتبات" },
  equipment: { en: "Equipment", ar: "أجهزة ومعدات" },
  marketing: { en: "Marketing", ar: "تسويق" },
  other: { en: "Other", ar: "أخرى" },
};

export function expenseCategoryLabel(cat: string, lang: Lang) {
  return EXPENSE_CATEGORIES[cat]?.[lang] ?? cat;
}
