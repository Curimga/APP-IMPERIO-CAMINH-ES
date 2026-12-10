type AccountSession = { user: { id: string } };

export function createAccountHandoff<Session extends AccountSession, Access>(options: {
  reset: (previousUserId: string | null) => void;
  load: (userId: string) => Promise<Access>;
  publish: (session: Session | null, access: Access | null, loading: boolean) => void;
}) {
  let userId: string | null = null;
  let version = 0;
  let current: Session | null = null;
  let loading = false;
  let access: Access | null = null;

  return async (session: Session | null, refresh = false) => {
    const nextId = session?.user.id ?? null;
    const changed = userId !== nextId;
    current = session;
    if (!changed && nextId && !refresh && (loading || access)) {
      options.publish(session, access, loading);
      return;
    }
    const request = ++version;
    if (changed) options.reset(userId);
    userId = nextId;
    access = null;
    loading = Boolean(session);
    options.publish(session, null, loading);
    if (!session) return;
    try {
      const result = await options.load(session.user.id);
      if (version !== request) return;
      access = result;
    } catch {
      if (version !== request) return;
    }
    loading = false;
    options.publish(current, access, loading);
  };
}
