import { describe, expect, it } from 'vitest';
import {
  authenticate,
  createSession,
  normalizeEmail,
  withRole,
} from '../../src/auth/authService';
import { DEMO_ACCOUNT } from '../../src/auth/roles';

describe('authentication and session helpers', () => {
  it('normalizes email case and surrounding spaces', () => {
    expect(normalizeEmail('  CUSTOMER@Demo.Example  ')).toBe('customer@demo.example');
  });

  it('authenticates the demo customer account with matching credentials', () => {
    expect(authenticate('customer@demo.example', 'demo')).toEqual(DEMO_ACCOUNT);
  });

  it('ignores email case and surrounding spaces', () => {
    expect(authenticate('  CUSTOMER@DEMO.EXAMPLE  ', 'demo')).toEqual(DEMO_ACCOUNT);
    expect(authenticate('\tCustomer@Demo.Example\n', 'demo')).toEqual(DEMO_ACCOUNT);
  });

  it('compares the password exactly', () => {
    expect(authenticate('customer@demo.example', 'Demo')).toBeNull();
    expect(authenticate('customer@demo.example', 'demo ')).toBeNull();
    expect(authenticate('customer@demo.example', '')).toBeNull();
  });

  it('rejects unknown emails and staff credentials with null', () => {
    expect(authenticate('other@demo.example', 'demo')).toBeNull();
    expect(authenticate('personnel@demo.example', 'demo')).toBeNull();
  });

  it('creates a persistent Customer session with identity, active role, and sign-in time', () => {
    const now = new Date('2026-12-18T09:30:00.000Z');
    const session = createSession(DEMO_ACCOUNT, now);

    expect(session).toEqual({
      email: 'customer@demo.example',
      name: 'Demo Customer',
      role: 'Customer',
      loggedInAt: '2026-12-18T09:30:00.000Z',
    });
    expect('expiresAt' in session).toBe(false);
    expect(Object.keys(session).sort()).toEqual([
      'email',
      'loggedInAt',
      'name',
      'role',
    ]);
  });

  it('switches role without changing identity or sign-in time', () => {
    const session = createSession(DEMO_ACCOUNT, new Date('2026-12-18T09:30:00.000Z'));
    const switched = withRole(session, 'Personnel');

    expect(switched).toEqual({ ...session, role: 'Personnel' });
    expect(switched.email).toBe(session.email);
    expect(switched.name).toBe(session.name);
    expect(switched.loggedInAt).toBe(session.loggedInAt);
    expect(session.role).toBe('Customer');
  });
});
