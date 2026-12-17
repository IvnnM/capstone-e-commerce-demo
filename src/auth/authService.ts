import type { DemoAccount, Role, Session } from '../types/entities';
import { DEMO_ACCOUNTS, isRole } from './roles';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Authenticates a demo account. Email ignores surrounding spaces and case,
 * the password is compared exactly, and the selected role must match the
 * account's assigned role. Returns null for every failure.
 */
export function authenticate(
  email: string,
  password: string,
  role: Role | string,
): DemoAccount | null {
  if (!isRole(role)) return null;

  const normalizedEmail = normalizeEmail(email);
  const account = DEMO_ACCOUNTS.find(
    (candidate) => candidate.email === normalizedEmail,
  );
  if (!account) return null;
  if (account.password !== password) return null;
  if (account.role !== role) return null;
  return account;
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
