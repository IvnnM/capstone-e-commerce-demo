export type Role = 'Customer' | 'Personnel';

export interface DemoAccount {
  name: string;
  email: string;
  password: string;
  role: Role;
}

export interface Session {
  email: string;
  name: string;
  role: Role;
  loggedInAt: string;
}

export type LoginResult = 'ok' | 'invalid' | 'storage-error';
