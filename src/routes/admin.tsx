import { useEffect } from "react";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AdminAuthProvider } from "@/lib/admin/auth";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { Toaster } from "@/components/ui/sonner";
import { LiveNotifications } from "@/components/admin/LiveNotifications";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
});

function AdminLayout() {
  return (
    <I18nProvider>
      <AdminAuthProvider>
        <AdminChrome />
        <Outlet />
      </AdminAuthProvider>
    </I18nProvider>
  );
}

/** Admin-wide pieces: toasts, live notifications and the home-screen manifest. */
function AdminChrome() {
  const { dir } = useI18n();

  // Lets the dashboard be added to a phone's home screen as an app, which
  // iPhone/iPad require before a website may show notifications.
  useEffect(() => {
    const added: HTMLElement[] = [];
    if (!document.querySelector('link[rel="manifest"]')) {
      const link = document.createElement("link");
      link.rel = "manifest";
      link.href = "/admin.webmanifest";
      document.head.appendChild(link);
      added.push(link);
    }
    if (!document.querySelector('meta[name="apple-mobile-web-app-capable"]')) {
      const meta = document.createElement("meta");
      meta.name = "apple-mobile-web-app-capable";
      meta.content = "yes";
      document.head.appendChild(meta);
      added.push(meta);
    }
    return () => added.forEach((el) => el.remove());
  }, []);

  return (
    <>
      <Toaster position="top-center" dir={dir} richColors closeButton />
      <LiveNotifications />
    </>
  );
}
