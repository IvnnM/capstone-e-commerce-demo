import type { DemoAccount, Role, Session } from '../types/entities';

export const ROLE_OPTIONS: readonly Role[] = ['Customer', 'Personnel'];

export const ROLE_LABELS: Record<Role, string> = {
  Customer: 'Customer',
  Personnel: 'Personnel',
};

export const DEMO_ACCOUNT: DemoAccount = {
  name: 'Demo Customer',
  email: 'customer@demo.example',
  password: 'demo',
  role: 'Customer',
};

export function isRole(value: unknown): value is Role {
  return value === 'Customer' || value === 'Personnel';
}

export function homeForRole(role: Role): '/shop' | '/dashboard' {
  return role === 'Customer' ? '/shop' : '/dashboard';
}

export function getLandingRoute(session: Session | null | undefined): string {
  return session ? homeForRole(session.role) : '/';
}
