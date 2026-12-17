'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { api, type Me } from '@/lib/api';

interface Session {
  token: string;
  me: Me;
}

interface SessionContextValue {
  session: Session | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/**
 * The access token lives only in memory (React state), never in localStorage (ADR 0005).
 * Reloading the page logs out until the refresh-token cookie arrives in step 3.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);

  const login = useCallback(async (email: string, password: string) => {
    const { accessToken } = await api<{ accessToken: string }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    const me = await api<Me>('/auth/me', { token: accessToken });
    setSession({ token: accessToken, me });
  }, []);

  const logout = useCallback(() => setSession(null), []);

  const value = useMemo(() => ({ session, login, logout }), [session, login, logout]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>');
  return value;
}
