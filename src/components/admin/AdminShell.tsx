import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  CalendarDays,
  ClipboardList,
  Globe,
  Hourglass,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAdminAuth, useAdminRole } from "@/lib/admin/auth";
import { roleLabel } from "@/lib/admin/format";
import { NotificationBell } from "@/components/admin/LiveNotifications";
import { disablePush } from "@/lib/notifications";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/admin", label: "adminOverview", icon: LayoutDashboard, soon: false },
  { to: "/admin/waiting-room", label: "adminWaitingRoom", icon: Hourglass, soon: false },
  { to: "/admin/appointments", label: "adminAppointments", icon: CalendarDays, soon: false },
  { to: "/admin/patients", label: "adminPatients", icon: Users, soon: false },
  { to: "/admin/billing", label: "adminBilling", icon: Receipt, soon: false },
  { to: "/admin/expenses", label: "adminExpenses", icon: Wallet, soon: false },
  { to: "/admin/reports", label: "adminReports", icon: ClipboardList, soon: false },
  { to: "/admin/settings", label: "adminSettings", icon: Settings, soon: false },
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const { state, signOut } = useAdminAuth();
  const role = useAdminRole();
  const navigate = useNavigate();
  const { lang, setLang, t, tr, dir } = useI18n();
  const [open, setOpen] = useState(false);

  const profile = state.status === "signed_in" ? state.profile : null;

  async function handleSignOut() {
    // A signed-out device must stop receiving patient notifications.
    await disablePush();
    await signOut();
    navigate({ to: "/admin/login" });
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-border px-5 py-5">
        <span className="grid h-10 w-10 place-items-center rounded-2xl bg-primary text-deep">
          <LayoutDashboard className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {tr("Enamel Admin", "إدارة إنامل")}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {tr("Dental House", "دنتال هاوس")}
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV.map(({ to, label, icon: Icon, soon }) =>
          soon ? (
            <span
              key={label}
              className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground/60"
              title={tr("Coming in a later phase", "قريبًا")}
            >
              <Icon className="h-4.5 w-4.5" />
              {t(label)}
              <span className="ms-auto rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                {tr("soon", "قريبًا")}
              </span>
            </span>
          ) : (
            <Link
              key={label}
              to={to}
              onClick={() => setOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                "text-muted-foreground hover:bg-secondary hover:text-deep",
                "data-[status=active]:bg-primary-soft data-[status=active]:text-deep",
              )}
              activeProps={{ "data-status": "active" }}
              activeOptions={{ exact: to === "/admin" }}
            >
              <Icon className="h-4.5 w-4.5" />
              {t(label)}
            </Link>
          ),
        )}
      </nav>

      <div className="border-t border-border p-3">
        <div className="rounded-xl bg-muted/60 px-3 py-2.5">
          <p className="truncate text-sm font-medium text-foreground">
            {profile?.full_name ?? tr("Staff", "موظف")}
          </p>
          <p className="text-xs text-muted-foreground">{role ? roleLabel(role, lang) : ""}</p>
        </div>
        <button
          onClick={handleSignOut}
          className="mt-2 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive"
        >
          <LogOut className="h-4.5 w-4.5" />
          {t("adminSignOut")}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-muted/40">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-64 border-e border-border bg-card lg:block">
        {sidebar}
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-foreground/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 start-0 w-72 border-e border-border bg-card shadow-elevated">
            <button
              onClick={() => setOpen(false)}
              className="absolute end-3 top-4 rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
              aria-label={tr("Close menu", "إغلاق القائمة")}
            >
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:ms-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-card/90 px-4 backdrop-blur lg:px-8">
          <button
            onClick={() => setOpen(true)}
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted lg:hidden"
            aria-label={tr("Open menu", "فتح القائمة")}
          >
            <Menu className="h-5 w-5" />
          </button>
          <p className="text-sm font-semibold text-foreground">{t("adminTitle")}</p>
          <button
            onClick={() => setLang(lang === "ar" ? "en" : "ar")}
            aria-label={tr("Switch language", "تغيير اللغة")}
            title={lang === "ar" ? "التبديل إلى الإنجليزية" : "Switch to Arabic"}
            className="flex items-center gap-1 rounded-lg border border-input px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-muted"
          >
            <Globe className={`h-3.5 w-3.5 ${dir === "rtl" ? "rotate-180" : ""}`} />
            <span>{lang === "ar" ? "English" : "العربية"}</span>
          </button>
          <div className="ms-auto flex items-center gap-2">
            <NotificationBell />
            <span className="hidden rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-deep sm:inline">
              {tr("Admin", "الإدارة")}
            </span>
          </div>
        </header>
        <main className="flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
