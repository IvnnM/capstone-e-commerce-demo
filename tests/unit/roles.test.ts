import { describe, expect, it } from 'vitest';
import {
  DEMO_ACCOUNTS,
  getLandingRoute,
  homeForRole,
  isRole,
  ROLE_LABELS,
  ROLE_OPTIONS,
} from '../../src/auth/roles';
import type { Session } from '../../src/types/entities';

describe('demo accounts and roles', () => {
  it('exposes exactly the two seeded demo accounts', () => {
    expect(DEMO_ACCOUNTS).toEqual([
      {
        name: 'Demo Customer',
        email: 'customer@demo.example',
        password: 'demo',
        role: 'Customer',
      },
      {
        name: 'Demo Personnel',
        email: 'personnel@demo.example',
        password: 'demo',
        role: 'Personnel',
      },
    ]);
    expect(DEMO_ACCOUNTS).toHaveLength(2);
  });

  it('offers Customer and Personnel as the only roles', () => {
    expect(ROLE_OPTIONS).toEqual(['Customer', 'Personnel']);
    expect(ROLE_LABELS).toEqual({ Customer: 'Customer', Personnel: 'Personnel' });
    expect(isRole('Customer')).toBe(true);
    expect(isRole('Personnel')).toBe(true);
    expect(isRole('Admin')).toBe(false);
    expect(isRole('')).toBe(false);
    expect(isRole(null)).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });

  it('maps each role to its home screen', () => {
    expect(homeForRole('Customer')).toBe('/shop');
    expect(homeForRole('Personnel')).toBe('/dashboard');
  });

  it('lands signed-in users on their role home and guests on /login', () => {
    const customer: Session = {
      email: 'customer@demo.example',
      name: 'Demo Customer',
      role: 'Customer',
      loggedInAt: '2026-12-18T00:00:00.000Z',
    };
    const personnel: Session = {
      email: 'personnel@demo.example',
      name: 'Demo Personnel',
      role: 'Personnel',
      loggedInAt: '2026-12-18T00:00:00.000Z',
    };

    expect(getLandingRoute(customer)).toBe('/shop');
    expect(getLandingRoute(personnel)).toBe('/dashboard');
    expect(getLandingRoute(null)).toBe('/login');
    expect(getLandingRoute(undefined)).toBe('/login');
  });
});
