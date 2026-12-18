import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { authenticate, createSession, withRole } from './authService';
import { isRole } from './roles';
import {
  clearAllData,
  getSession,
  setSession as persistSession,
} from '../data/db';
import { clearAllDrafts } from '../data/drafts';
import { ensureSeedData, reseedInitialData } from '../data/seed';
import type { LoginResult, Role, Session } from '../types/entities';

interface AuthContextValue {
  session: Session | null;
  role: Role | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => LoginResult;
  logout: () => void;
  switchRole: (role: Role) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<Session | null>(() => {
    ensureSeedData();
    return getSession();
  });

  const login = useCallback(
    (email: string, password: string): LoginResult => {
      const account = authenticate(email, password);
      if (!account) return 'invalid';

      const nextSession = createSession(account);
      try {
        persistSession(nextSession);
      } catch {
        return 'storage-error';
      }

      setSessionState(nextSession);
      return 'ok';
    },
    [],
  );

  const logout = useCallback(() => {
    clearAllData();
    clearAllDrafts();
    reseedInitialData();
    setSessionState(null);
  }, []);

  const switchRole = useCallback(
    (role: Role) => {
      if (!session || !isRole(role) || session.role === role) return;

      const nextSession = withRole(session, role);
      try {
        persistSession(nextSession);
      } catch {
        return;
      }
      setSessionState(nextSession);
    },
    [session],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      role: session?.role ?? null,
      isAuthenticated: session !== null,
      login,
      logout,
      switchRole,
    }),
    [session, login, logout, switchRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
