import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  loginSchema,
  registerSchema,
} from '@/lib/validation/auth';

import {
  sessionCookieOptions,
  expiredCookieOptions,
  SESSION_MAX_AGE,
} from '@/lib/auth/session';

import { safeRedirect } from '@/lib/auth/redirect';

const validLogin = {
  email: 'customer@example.com',
  password: 'TestPassword123!',
};

const validRegistration = {
  ...validLogin,
  name: 'Test Customer',
};

describe('Login validation', () => {
  it('accepts valid credentials', () => {
    expect(
      loginSchema.safeParse(validLogin).success,
    ).toBe(true);
  });

  it('normalizes email addresses', () => {
    expect(loginSchema.parse({
      ...validLogin,
      email: ' CUSTOMER@EXAMPLE.COM ',
    }).email).toBe('customer@example.com');
  });

  it.each([
    '',
    'invalid-email',
    'customer@',
    null,
    123,
    { $ne: null },
    ['customer@example.com'],
  ])('rejects invalid email %j', email => {
    expect(loginSchema.safeParse({
      ...validLogin,
      email,
    }).success).toBe(false);
  });

  it.each([
    '',
    null,
    123,
    {},
    [],
    'a'.repeat(73),
    'ä'.repeat(37),
  ])('rejects invalid password %j', password => {
    expect(loginSchema.safeParse({
      ...validLogin,
      password,
    }).success).toBe(false);
  });

  it('rejects injected administrator privileges', () => {
    expect(loginSchema.safeParse({
      ...validLogin,
      role: 'admin',
    }).success).toBe(false);
  });
});

describe('Registration validation', () => {
  it('accepts valid registration', () => {
    expect(
      registerSchema.safeParse(validRegistration).success,
    ).toBe(true);
  });

  it('trims the customer name', () => {
    expect(registerSchema.parse({
      ...validRegistration,
      name: '  Test Customer  ',
    }).name).toBe('Test Customer');
  });

  it.each([
    '',
    '   ',
    null,
    123,
    'a'.repeat(101),
  ])('rejects invalid name %j', name => {
    expect(registerSchema.safeParse({
      ...validRegistration,
      name,
    }).success).toBe(false);
  });

  it.each([
    '',
    '1234567',
    'a'.repeat(73),
    'ä'.repeat(37),
    null,
    {},
  ])('rejects invalid password %j', password => {
    expect(registerSchema.safeParse({
      ...validRegistration,
      password,
    }).success).toBe(false);
  });

  it('accepts an eight-character password', () => {
    expect(registerSchema.safeParse({
      ...validRegistration,
      password: '12345678',
    }).success).toBe(true);
  });

  it('accepts the bcrypt byte boundary', () => {
    expect(registerSchema.safeParse({
      ...validRegistration,
      password: 'a'.repeat(72),
    }).success).toBe(true);
  });

  it.each([
    { role: 'admin' },
    { isAdmin: true },
    { userId: 'another-user' },
    { passwordHash: 'invalid' },
  ])('rejects unauthorized fields %j', fields => {
    expect(registerSchema.safeParse({
      ...validRegistration,
      ...fields,
    }).success).toBe(false);
  });
});

describe('Session cookie security', () => {
  it('uses HTTP-only production cookies', () => {
    vi.stubEnv('NODE_ENV', 'production');

    expect(sessionCookieOptions()).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE,
    });
  });

  it('supports local HTTP development', () => {
    vi.stubEnv('NODE_ENV', 'development');

    expect(sessionCookieOptions().secure).toBe(false);
    expect(sessionCookieOptions().httpOnly).toBe(true);
  });

  it('expires the session during logout', () => {
    expect(expiredCookieOptions()).toMatchObject({
      httpOnly: true,
      maxAge: 0,
      expires: new Date(0),
      path: '/',
    });
  });

  it('uses the configured thirty-day lifetime', () => {
    expect(SESSION_MAX_AGE).toBe(2592000);
  });
});

describe('Safe authentication redirects', () => {
  it.each([
    '/',
    '/profile',
    '/checkout',
    '/profile/orders?page=2',
    '/products#details',
  ])('accepts local destination %s', destination => {
    expect(safeRedirect(destination)).toBe(destination);
  });

  it.each([
    null,
    undefined,
    '',
    'https://malicious.example',
    'http://malicious.example',
    '//malicious.example',
    '/\\malicious.example',
    '\\malicious.example',
    'javascript:alert(1)',
    'data:text/html,test',
    'profile',
    '/\n/malicious.example',
    '/\t/malicious.example',
    ' /profile',
  ])('rejects unsafe destination %j', destination => {
    expect(safeRedirect(destination)).toBe('/');
  });
});

describe('Normalized redirect security', () => {
  it.each([
    '/..//malicious.example',
    '/a/..//malicious.example',
    '/%2e%2e//malicious.example',
  ])('rejects normalized unsafe redirect %s', destination => {
    expect(safeRedirect(destination)).toBe('/');
  });

  it('supports safe path normalization', () => {
    expect(safeRedirect('/a/../profile')).toBe('/profile');
  });
});
