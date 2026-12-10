import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { createAccountHandoff } from "./account-handoff";
import { queryClient } from "@/lib/query-client";

export type AppRole = "admin" | "financeiro" | "secretaria" | "patio";
export type ProfileStatus = "pending" | "active" | "blocked";

export interface AppProfile {
  id: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  status: ProfileStatus;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: AppProfile | null;
  roles: AppRole[];
  loading: boolean;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  hasRole: (r: AppRole) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const APP_STORAGE_PREFIX = "imperio:";
const SUPABASE_AUTH_STORAGE_KEY = (() => {
  try {
    const host = new URL(import.meta.env.VITE_SUPABASE_URL).hostname;
    const projectRef = host.split(".")[0];
    return projectRef ? `sb-${projectRef}-auth-token` : null;
  } catch {
    return null;
  }
})();

function isAppStorageKey(key: string) {
  return (
    key.startsWith(APP_STORAGE_PREFIX) ||
    (SUPABASE_AUTH_STORAGE_KEY !== null && key.startsWith(SUPABASE_AUTH_STORAGE_KEY))
  );
}

function clearAppStorage(storage: Storage | undefined, includeAuth = true) {
  if (!storage) return;
  for (let i = storage.length - 1; i >= 0; i -= 1) {
    const key = storage.key(i);
    // O opt-in de push pertence ao aparelho e precisa sobreviver ao logout.
    // A subscription é desvinculada da conta e recriada no próximo login.
    if (key && isAppStorageKey(key) && key !== "imperio:push-opt-in" && (includeAuth || key.startsWith(APP_STORAGE_PREFIX))) {
      storage.removeItem(key);
    }
  }
}

async function clearAppIndexedDB() {
  if (typeof indexedDB === "undefined" || typeof indexedDB.databases !== "function") return;
  const databases = await indexedDB.databases();
  await Promise.all(
    databases
      .map((db) => db.name)
      .filter((name): name is string => Boolean(name && name.startsWith(APP_STORAGE_PREFIX)))
      .map(
        (name) =>
          new Promise<void>((resolve) => {
            const request = indexedDB.deleteDatabase(name);
            request.onsuccess = () => resolve();
            request.onerror = () => resolve();
            request.onblocked = () => resolve();
          }),
      ),
  );
}

async function clearAuthenticatedAppState() {
  supabase.getChannels().forEach((channel) => {
    void supabase.removeChannel(channel);
  });
  await queryClient.cancelQueries();
  queryClient.clear();
  if (typeof window !== "undefined") {
    clearAppStorage(window.localStorage);
    clearAppStorage(window.sessionStorage);
    await clearAppIndexedDB();
  }
}

async function loadProfile(userId: string): Promise<{ profile: AppProfile | null; roles: AppRole[] }> {
  const [{ data: profile, error: profileError }, { data: rolesData, error: rolesError }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, phone, avatar_url, status").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
  ]);
  if (profileError || rolesError || profile?.id !== userId) throw new Error("Acesso indisponível.");
  return {
    profile: (profile as AppProfile | null) ?? null,
    roles: ((rolesData ?? []) as { role: AppRole }[]).map((r) => r.role),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);
  const signingOut = useRef(false);
  const handoff = useMemo(() => {
    let diskCleanup = Promise.resolve();
    return createAccountHandoff<Session, Awaited<ReturnType<typeof loadProfile>>>({
    reset: (previousUserId) => {
      void queryClient.cancelQueries();
      queryClient.clear();
      for (const channel of supabase.getChannels()) void supabase.removeChannel(channel);
      if (previousUserId && typeof window !== "undefined") {
        clearAppStorage(window.localStorage, false);
        clearAppStorage(window.sessionStorage, false);
        diskCleanup = diskCleanup.then(clearAppIndexedDB).catch(() => undefined);
      }
    },
    load: async (id) => {
      // Não iniciar consultas do novo perfil até limpar dados persistidos do anterior.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      await diskCleanup;
      return loadProfile(id);
    },
    publish: (next, access, pending) => {
      setSession(next);
      setProfile(access?.profile ?? null);
      setRoles(access?.roles ?? []);
      setLoading(pending);
    },
    });
  }, []);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      if (signingOut.current) return;
      // Publica a perda de acesso antes de aguardar o perfil; adia o I/O do SDK.
      void handoff(next);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, [handoff]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      roles,
      loading,
      hasRole: (r) => roles.includes(r),
      signOut: async () => {
        if (signingOut.current) return;
        signingOut.current = true;
        void handoff(null);
        let signOutError: unknown = null;
        try {
          const { error } = await supabase.auth.signOut();
          signOutError = error;
        } catch (error) {
          signOutError = error;
        } finally {
          try { await clearAuthenticatedAppState(); }
          finally { signingOut.current = false; }
        }
        if (signOutError) throw new Error("Falha ao encerrar a sessão com segurança.");
      },
      refresh: async () => {
        const { data } = await supabase.auth.getSession();
        if (!signingOut.current && data.session?.user.id === session?.user.id) await handoff(data.session, true);
      },
    }),
    [session, profile, roles, loading, handoff]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
