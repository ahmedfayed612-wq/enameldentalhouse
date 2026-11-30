import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AdminAuthProvider } from "@/lib/admin/auth";
import { I18nProvider } from "@/lib/i18n";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
});

function AdminLayout() {
  return (
    <I18nProvider>
      <AdminAuthProvider>
        <Outlet />
      </AdminAuthProvider>
    </I18nProvider>
  );
}
