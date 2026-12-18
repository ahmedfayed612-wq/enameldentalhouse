import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import {
  NEXT_STATUS,
  STATUS_META,
  fmtTime12,
  statusLabel,
  type AppointmentStatus,
} from "@/lib/admin/appointments";
import { fmtMoney } from "@/lib/admin/format";

export type AppointmentRow = {
  id: string;
  patient_id: string;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  source: string;
  notes: string | null;
  dentist_id?: string | null;
  service_id?: string | null;
  patients: { full_name: string; phone: string | null } | null;
  services: { code: string; name_en: string; name_ar: string | null } | null;
};

export const APPOINTMENT_SELECT =
  "patient_id, id, starts_at, ends_at, status, source, notes, dentist_id, service_id, patients(full_name, phone), services(code, name_en, name_ar)";

export function StatusPill({ status }: { status: AppointmentStatus }) {
  const { lang } = useI18n();
  const meta = STATUS_META[status];
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${meta.cls}`}>
      {statusLabel(status, lang)}
    </span>
  );
}

export function AppointmentItem({
  a,
  onStatus,
  onEdit,
  compact,
  balance,
}: {
  a: AppointmentRow;
  onStatus: (a: AppointmentRow, to: AppointmentStatus) => void;
  onEdit?: (a: AppointmentRow) => void;
  compact?: boolean;
  /** Amount the patient still owes from earlier invoices (shown when > 0). */
  balance?: number;
}) {
  const { t, tr, lang } = useI18n();
  const next = NEXT_STATUS[a.status];
  const canNoShow = a.status === "arrived" || a.status === "waiting";
  const canCancel = !["completed", "cancelled", "no_show"].includes(a.status);

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      <span
        className="min-w-[118px] shrink-0 text-sm font-semibold tabular-nums text-foreground"
        dir="ltr"
      >
        {fmtTime12(a.starts_at, lang)} – {fmtTime12(a.ends_at, lang)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {a.patients?.full_name ?? t("apptUnknownPatient")}
        </p>
        {!compact && (
          <p className="truncate text-xs text-muted-foreground">
            {a.services
              ? lang === "ar"
                ? (a.services.name_ar ?? a.services.name_en)
                : a.services.name_en
              : t("apptService")}
            {a.patients?.phone ? ` · ${a.patients.phone}` : ""}
            {a.source === "web" && ` · ${t("apptWeb")}`}
          </p>
        )}
        {balance != null && balance > 0 && (
          <p className="mt-0.5 text-xs font-semibold text-amber-700">
            {tr("Still owes", "متبقي عليه")}: {fmtMoney(balance, lang)}
          </p>
        )}
        {a.notes && (
          <p className="mt-0.5 truncate text-xs italic text-muted-foreground">{a.notes}</p>
        )}
      </div>
      <StatusPill status={a.status} />
      <div className="flex items-center gap-1.5">
        {next && (
          <Button size="sm" variant="secondary" onClick={() => onStatus(a, next)}>
            {lang === "ar" ? "←" : "→"} {statusLabel(next, lang)}
          </Button>
        )}
        {canNoShow && (
          <Button size="sm" variant="outline" onClick={() => onStatus(a, "no_show")}>
            {t("apptNoShow")}
          </Button>
        )}
        {canCancel && (
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive hover:bg-destructive/10"
            onClick={() => {
              if (window.confirm(t("apptCancelConfirm"))) onStatus(a, "cancelled");
            }}
          >
            {t("apptCancel")}
          </Button>
        )}
        {onEdit && !["completed", "cancelled", "no_show"].includes(a.status) && (
          <Button size="sm" variant="ghost" onClick={() => onEdit(a)}>
            {t("apptEdit")}
          </Button>
        )}
      </div>
    </li>
  );
}
