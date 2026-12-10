import { createFileRoute, Outlet, redirect, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useRealtimeSync } from "@/components/dashboard/use-realtime-sync";
import { AppShell } from "@/components/mobile/app-shell";
import { PushNotificationsProvider } from "@/hooks/use-push-notifications";
import { defaultRouteForRoles, isPatio, isPathAllowedForRoles } from "@/lib/mobile/perm";

export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    // Validação de sessão apenas no cliente (SSR ainda não tem localStorage).
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
  },
  component: AppLayout,
});

function AppLayout() {
  const { loading, session, profile, roles } = useAuth();
  const location = useLocation();
  const nav = useNavigate();

  // Sincronização em tempo real — o mesmo hub do CRM, com invalidação seletiva
  // por tabela (as chaves mobile estão registradas no TABLE_KEYS do próprio hub).
  const accountReady = !loading && profile?.id === session?.user.id && profile?.status === "active" && roles.length > 0;
  useRealtimeSync([], accountReady);

  useEffect(() => {
    if (loading) return;
    if (!session) {
      nav({ to: "/login" });
      return;
    }
    if (profile && profile.status !== "active") {
      nav({ to: "/aguardando-aprovacao" });
    }
  }, [loading, session, profile, nav]);

  useEffect(() => {
    if (loading || !session || profile?.status !== "active") return;
    if (!isPathAllowedForRoles(location.pathname, roles)) {
      nav({ to: defaultRouteForRoles(roles), replace: true });
    }
  }, [loading, session, profile, roles, location.pathname, nav]);

  // Fallback do clique na notificação do Service Worker quando a navegação
  // direta do cliente não está disponível (ver public/sw.js).
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const handler = (event: MessageEvent) => {
      const data = event.data as { type?: string; link?: string } | null;
      if (data?.type === "imperio:notification-click" && typeof data.link === "string") {
        nav({ to: data.link as never });
      }
    };
    navigator.serviceWorker.addEventListener("message", handler);
    return () => navigator.serviceWorker.removeEventListener("message", handler);
  }, [nav]);

  if (!accountReady) {
    return (
      <div className="min-h-dvh grid place-items-center bg-[#0B0B0B]">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gold text-gold-foreground font-extrabold">
            IMP
          </div>
          <div className="text-sm text-muted-foreground">Carregando...</div>
        </div>
      </div>
    );
  }

  if (!isPathAllowedForRoles(location.pathname, roles)) return null;

  if (isPatio(roles)) {
    return <AppShell key={session?.user.id}><Outlet /></AppShell>;
  }

  return (
    <PushNotificationsProvider key={session?.user.id}>
      <AppShell>
        <Outlet />
      </AppShell>
    </PushNotificationsProvider>
  );
}
