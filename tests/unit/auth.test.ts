import { describe, expect, it } from 'vitest';
import {
  authenticate,
  createSession,
  normalizeEmail,
  withRole,
} from '../../src/auth/authService';
import { DEMO_ACCOUNTS } from '../../src/auth/roles';

const customer = DEMO_ACCOUNTS[0]!;
const personnel = DEMO_ACCOUNTS[1]!;

describe('authentication and session helpers', () => {
  it('normalizes email case and surrounding spaces', () => {
    expect(normalizeEmail('  CUSTOMER@Demo.Example  ')).toBe('customer@demo.example');
  });

  it('authenticates each demo account with matching credentials and role', () => {
    expect(authenticate('customer@demo.example', 'demo', 'Customer')).toEqual(customer);
    expect(authenticate('personnel@demo.example', 'demo', 'Personnel')).toEqual(personnel);
  });

  it('ignores email case and surrounding spaces', () => {
    expect(authenticate('  CUSTOMER@DEMO.EXAMPLE  ', 'demo', 'Customer')).toEqual(customer);
    expect(authenticate('\tPersonnel@Demo.Example\n', 'demo', 'Personnel')).toEqual(
      personnel,
    );
  });

  it('compares the password exactly', () => {
    expect(authenticate('customer@demo.example', 'Demo', 'Customer')).toBeNull();
    expect(authenticate('customer@demo.example', 'demo ', 'Customer')).toBeNull();
    expect(authenticate('customer@demo.example', '', 'Customer')).toBeNull();
  });

  it('rejects unknown emails, wrong roles, and invalid roles with null', () => {
    expect(authenticate('other@demo.example', 'demo', 'Customer')).toBeNull();
    expect(authenticate('customer@demo.example', 'demo', 'Personnel')).toBeNull();
    expect(authenticate('personnel@demo.example', 'demo', 'Customer')).toBeNull();
    expect(authenticate('customer@demo.example', 'demo', 'Admin')).toBeNull();
    expect(authenticate('customer@demo.example', 'demo', '')).toBeNull();
  });

  it('creates a persistent session with identity, active role, and sign-in time', () => {
    const now = new Date('2026-12-18T09:30:00.000Z');
    const session = createSession(customer, now);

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
    const session = createSession(personnel, new Date('2026-12-18T09:30:00.000Z'));
    const switched = withRole(session, 'Customer');

    expect(switched).toEqual({ ...session, role: 'Customer' });
    expect(switched.email).toBe(session.email);
    expect(switched.name).toBe(session.name);
    expect(switched.loggedInAt).toBe(session.loggedInAt);
    expect(session.role).toBe('Personnel');
  });
});
