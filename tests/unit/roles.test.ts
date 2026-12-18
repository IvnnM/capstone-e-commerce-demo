import { describe, expect, it } from 'vitest';
import {
  DEMO_ACCOUNT,
  getLandingRoute,
  homeForRole,
  isRole,
  ROLE_LABELS,
  ROLE_OPTIONS,
} from '../../src/auth/roles';
import type { Session } from '../../src/types/entities';

describe('demo accounts and roles', () => {
  it('exposes exactly one seeded demo account', () => {
    expect(DEMO_ACCOUNT).toEqual({
      name: 'Demo Customer',
      email: 'customer@demo.example',
      password: 'demo',
      role: 'Customer',
    });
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

  it('lands signed-in users on their role home and guests on the public landing', () => {
    const customer: Session = {
      email: 'customer@demo.example',
      name: 'Demo Customer',
      role: 'Customer',
      loggedInAt: '2026-12-18T00:00:00.000Z',
    };
    const personnel: Session = {
      ...customer,
      role: 'Personnel',
    };

    expect(getLandingRoute(customer)).toBe('/shop');
    expect(getLandingRoute(personnel)).toBe('/dashboard');
    expect(getLandingRoute(null)).toBe('/');
    expect(getLandingRoute(undefined)).toBe('/');
  });
});
