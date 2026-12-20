import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';

import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { SignJWT } from 'jose';

import {
  generateToken,
  verifyToken,
  getTokenFromRequest,
  isAuthenticated,
  requireAuth,
  requireRole,
} from '@/lib/auth/utils';

const TEST_SECRET = randomBytes(32).toString('hex');

const USER = {
  userId: 'test-user-001',
  role: 'user',
};

const ADMIN = {
  userId: 'test-admin-001',
  role: 'admin',
};

function request(
  authorization?: string,
  cookie?: string,
): NextRequest {
  const headers = new Headers();

  if (authorization !== undefined) {
    headers.set('authorization', authorization);
  }

  if (cookie !== undefined) {
    headers.set('cookie', `token=${cookie}`);
  }

  return new NextRequest(
    'http://localhost:3000/api/test',
    { headers },
  );
}

async function signedToken(
  payload: Record<string, unknown>,
  expiration = '1h',
  algorithm = 'HS256',
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: algorithm })
    .setIssuedAt()
    .setExpirationTime(expiration)
    .sign(new TextEncoder().encode(TEST_SECRET));
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', TEST_SECRET);

  vi.spyOn(console, 'error')
    .mockImplementation(() => {});
});

describe('JWT generation', () => {
  it('generates a valid user token', async () => {
    const token = await generateToken(USER);

    expect(token.split('.')).toHaveLength(3);
    expect(await verifyToken(token)).toEqual(USER);
  });

  it('generates a valid admin token', async () => {
    const token = await generateToken(ADMIN);

    expect(await verifyToken(token)).toEqual(ADMIN);
  });

  it.each(['', 'short-secret'])(
    'rejects missing or weak signing configuration: %s',
    async (secret) => {
      vi.stubEnv('JWT_SECRET', secret);

      await expect(generateToken(USER))
        .rejects.toThrow('JWT_SECRET');
    },
  );
});

describe('JWT verification', () => {
  it.each([
    '',
    'undefined',
    '[object Object]',
    'invalid-token',
    'a.b.c',
  ])('rejects invalid token: %s', async (token) => {
    expect(await verifyToken(token)).toBeNull();
  });

  it('rejects an expired token', async () => {
    const token = await signedToken(USER, '-1h');

    expect(await verifyToken(token)).toBeNull();
  });

  it('rejects a tampered signature', async () => {
    const token = await generateToken(USER);

    const [header, payload, signature] = token.split('.');

    const modified =
      (signature[0] === 'A' ? 'B' : 'A') +
      signature.slice(1);

    expect(
      await verifyToken(
        `${header}.${payload}.${modified}`,
      ),
    ).toBeNull();
  });

  it('rejects tokens signed with another secret', async () => {
    const token = await generateToken(USER);

    vi.stubEnv(
      'JWT_SECRET',
      randomBytes(32).toString('hex'),
    );

    expect(await verifyToken(token)).toBeNull();
  });

  it('rejects verification without a secret', async () => {
    const token = await generateToken(USER);

    vi.stubEnv('JWT_SECRET', '');

    expect(await verifyToken(token)).toBeNull();
  });

  it('rejects an unsupported signing algorithm', async () => {
    const token = await signedToken(
      USER,
      '1h',
      'HS384',
    );

    expect(await verifyToken(token)).toBeNull();
  });

  it.each([
    { role: 'user' },
    { userId: 'test-user' },
    { userId: '', role: 'user' },
    { userId: 123, role: 'user' },
    { userId: 'test-user', role: 123 },
    { userId: 'test-user', role: 'superadmin' },
  ])('rejects invalid claims: %j', async (payload) => {
    const token = await signedToken(payload);

    expect(await verifyToken(token)).toBeNull();
  });
});

describe('Request token extraction', () => {
  it('extracts a Bearer token', () => {
    expect(
      getTokenFromRequest(request('Bearer abc123')),
    ).toBe('abc123');
  });

  it('extracts a cookie token', () => {
    expect(
      getTokenFromRequest(
        request(undefined, 'cookie-token'),
      ),
    ).toBe('cookie-token');
  });

  it('prioritizes the Bearer token', () => {
    expect(
      getTokenFromRequest(
        request('Bearer header-token', 'cookie-token'),
      ),
    ).toBe('header-token');
  });

  it('returns null without credentials', () => {
    expect(
      getTokenFromRequest(request()),
    ).toBeNull();
  });

  it.each([
    'Basic abc123',
    'Bearer undefined',
    'Bearer [object Object]',
    'Bearer',
  ])('rejects invalid header: %s', (header) => {
    expect(
      getTokenFromRequest(request(header)),
    ).toBeNull();
  });

  it('falls back to a cookie for an invalid header', () => {
    expect(
      getTokenFromRequest(
        request('Bearer undefined', 'cookie-token'),
      ),
    ).toBe('cookie-token');
  });

  it('rejects an invalid cookie token', () => {
    expect(
      getTokenFromRequest(
        request(undefined, 'undefined'),
      ),
    ).toBeNull();
  });
});

describe('Authentication enforcement', () => {
  it('authenticates a valid request', async () => {
    const token = await generateToken(USER);

    expect(
      await isAuthenticated(
        request(`Bearer ${token}`),
      ),
    ).toEqual(USER);
  });

  it('authenticates using a cookie', async () => {
    const token = await generateToken(USER);

    expect(
      await isAuthenticated(
        request(undefined, token),
      ),
    ).toEqual(USER);
  });

  it('rejects anonymous authentication', async () => {
    expect(
      await isAuthenticated(request()),
    ).toBeNull();
  });

  it('rejects malformed credentials', async () => {
    expect(
      await isAuthenticated(
        request('Bearer invalid-token'),
      ),
    ).toBeNull();
  });

  it('requires authentication', async () => {
    await expect(requireAuth(request()))
      .rejects.toThrow('Authentication required');
  });

  it('returns authenticated user details', async () => {
    const token = await generateToken(USER);

    expect(
      await requireAuth(request(`Bearer ${token}`)),
    ).toEqual(USER);
  });
});

describe('Role-based access control', () => {
  it('allows administrators', async () => {
    const token = await generateToken(ADMIN);

    expect(
      await requireRole(
        request(`Bearer ${token}`),
        ['admin'],
      ),
    ).toEqual(ADMIN);
  });

  it('denies users access to admin operations', async () => {
    const token = await generateToken(USER);

    await expect(
      requireRole(
        request(`Bearer ${token}`),
        ['admin'],
      ),
    ).rejects.toThrow('Insufficient permissions');
  });

  it('rejects anonymous role checks', async () => {
    await expect(
      requireRole(request(), ['admin']),
    ).rejects.toThrow('Authentication required');
  });

  it('allows multiple authorized roles', async () => {
    const token = await generateToken(USER);

    expect(
      await requireRole(
        request(`Bearer ${token}`),
        ['admin', 'user'],
      ),
    ).toEqual(USER);
  });

  it('denies access when no roles are allowed', async () => {
    const token = await generateToken(ADMIN);

    await expect(
      requireRole(request(`Bearer ${token}`), []),
    ).rejects.toThrow('Insufficient permissions');
  });
});
