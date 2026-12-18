import type { DemoAccount, Role, Session } from '../types/entities';
import { DEMO_ACCOUNT } from './roles';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Authenticates the single demo account. Email ignores surrounding spaces
 * and case, and the password is compared exactly. Returns null for every
 * failure, including staff credentials.
 */
export function authenticate(
  email: string,
  password: string,
): DemoAccount | null {
  const normalizedEmail = normalizeEmail(email);
  if (normalizedEmail !== DEMO_ACCOUNT.email) return null;
  if (DEMO_ACCOUNT.password !== password) return null;
  return DEMO_ACCOUNT;
}

export function createSession(account: DemoAccount, now = new Date()): Session {
  return {
    email: account.email,
    name: account.name,
    role: account.role,
    loggedInAt: now.toISOString(),
  };
}

export function withRole(session: Session, role: Role): Session {
  return { ...session, role };
}
