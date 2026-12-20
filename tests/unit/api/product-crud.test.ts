import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  findOne: vi.fn(),
  create: vi.fn(),
  findOneAndUpdate: vi.fn(),
  findOneAndDelete: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  default: mocks.connect,
}));

vi.mock('@/lib/models/product', () => ({
  default: {
    findOne: mocks.findOne,
    create: mocks.create,
    findOneAndUpdate: mocks.findOneAndUpdate,
    findOneAndDelete: mocks.findOneAndDelete,
  },
}));

import { generateToken } from '@/lib/auth/utils';

import {
  GET,
  POST,
  PUT,
  DELETE,
} from '@/app/api/products/[productId]/route';

const TEST_SECRET = randomBytes(32).toString('hex');

const product = {
  originalId: 'product-001',
  title: 'Test Laptop',
  description: 'Laptop description',
  price: 799,
  amount: 10,
  shop_category: 'gadgets',
};

const context = (productId = product.originalId) => ({
  params: Promise.resolve({ productId }),
});

let adminToken: string;
let userToken: string;

function request(
  method: string,
  token?: string,
  body?: unknown,
) {
  const headers = new Headers({
    'content-type': 'application/json',
  });

  if (token) {
    headers.set('authorization', `Bearer ${token}`);
  }

  return new NextRequest(
    'http://localhost/api/products/product-001',
    {
      method,
      headers,
      body: body === undefined
        ? undefined
        : JSON.stringify(body),
    },
  );
}

function expectNoDatabaseAccess() {
  expect(mocks.connect).not.toHaveBeenCalled();
  expect(mocks.findOne).not.toHaveBeenCalled();
  expect(mocks.create).not.toHaveBeenCalled();
  expect(mocks.findOneAndUpdate).not.toHaveBeenCalled();
  expect(mocks.findOneAndDelete).not.toHaveBeenCalled();
}

beforeEach(async () => {
  vi.resetAllMocks();

  vi.stubEnv('JWT_SECRET', TEST_SECRET);

  vi.spyOn(console, 'error')
    .mockImplementation(() => {});

  mocks.connect.mockResolvedValue(undefined);

  adminToken = await generateToken({
    userId: 'admin-001',
    role: 'admin',
  });

  userToken = await generateToken({
    userId: 'user-001',
    role: 'user',
  });
});

describe('GET individual product', () => {
  it('returns an existing product', async () => {
    mocks.findOne.mockResolvedValue(product);

    const response = await GET(
      request('GET'),
      context(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(product);

    expect(mocks.findOne).toHaveBeenCalledWith({
      originalId: product.originalId,
    });
  });

  it('returns 404 for a missing product', async () => {
    mocks.findOne.mockResolvedValue(null);

    const response = await GET(
      request('GET'),
      context(),
    );

    expect(response.status).toBe(404);
  });

  it.each(['', '   ', 'x'.repeat(201)])(
    'rejects invalid identifier',
    async (id) => {
      const response = await GET(
        request('GET'),
        context(id),
      );

      expect(response.status).toBe(400);
      expectNoDatabaseAccess();
    },
  );

  it('does not disclose database errors', async () => {
    mocks.findOne.mockRejectedValue(
      new Error('Internal database connection details'),
    );

    const response = await GET(
      request('GET'),
      context(),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });
  });
});

describe('Product write authorization', () => {
  const handlers = [
    ['POST', POST],
    ['PUT', PUT],
    ['DELETE', DELETE],
  ] as const;

  it.each(handlers)(
    '%s rejects anonymous requests',
    async (method, handler) => {
      const response = await handler(
        request(
          method,
          undefined,
          method === 'DELETE' ? undefined : product,
        ),
        context(),
      );

      expect(response.status).toBe(401);
      expectNoDatabaseAccess();
    },
  );

  it.each(handlers)(
    '%s rejects normal users',
    async (method, handler) => {
      const response = await handler(
        request(
          method,
          userToken,
          method === 'DELETE' ? undefined : product,
        ),
        context(),
      );

      expect(response.status).toBe(403);
      expectNoDatabaseAccess();
    },
  );

  it.each(handlers)(
    '%s rejects malformed JWT tokens',
    async (method, handler) => {
      const response = await handler(
        request(
          method,
          'invalid-token',
          method === 'DELETE' ? undefined : product,
        ),
        context(),
      );

      expect(response.status).toBe(401);
      expectNoDatabaseAccess();
    },
  );

  it.each(handlers)(
    '%s rejects invalid product identifiers',
    async (method, handler) => {
      const response = await handler(
        request(
          method,
          adminToken,
          method === 'DELETE' ? undefined : product,
        ),
        context(''),
      );

      expect(response.status).toBe(400);
      expectNoDatabaseAccess();
    },
  );
});

describe('POST individual product', () => {
  it('allows administrator creation', async () => {
    mocks.create.mockResolvedValue(product);

    const response = await POST(
      request('POST', adminToken, product),
      context(),
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(product);
    expect(mocks.create).toHaveBeenCalledWith(product);
  });

  it('uses the path ID when body ID is absent', async () => {
    const { originalId, ...body } = product;

    mocks.create.mockResolvedValue(product);

    const response = await POST(
      request('POST', adminToken, body),
      context(originalId),
    );

    expect(response.status).toBe(201);
    expect(mocks.create).toHaveBeenCalledWith(product);
  });

  it('rejects mismatched identifiers', async () => {
    const response = await POST(
      request('POST', adminToken, {
        ...product,
        originalId: 'different-id',
      }),
      context(),
    );

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it.each([
    { price: -1 },
    { amount: -1 },
    { title: '' },
    { $set: { price: 0 } },
    { unknownField: true },
  ])('rejects invalid creation payload %j', async (input) => {
    const response = await POST(
      request('POST', adminToken, {
        ...product,
        ...input,
      }),
      context(),
    );

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it('returns 409 for duplicate products', async () => {
    mocks.create.mockRejectedValue({
      code: 11000,
    });

    const response = await POST(
      request('POST', adminToken, product),
      context(),
    );

    expect(response.status).toBe(409);
  });

  it('rejects malformed JSON', async () => {
    const malformed = new NextRequest(
      'http://localhost/api/products/product-001',
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'content-type': 'application/json',
        },
        body: '{invalid',
      },
    );

    const response = await POST(
      malformed,
      context(),
    );

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it('handles database connection failure', async () => {
    mocks.connect.mockRejectedValue(
      new Error('Database unavailable'),
    );

    const response = await POST(
      request('POST', adminToken, product),
      context(),
    );

    expect(response.status).toBe(500);
    expect(mocks.create).not.toHaveBeenCalled();
  });
});

describe('PUT individual product', () => {
  it('updates only validated fields', async () => {
    const update = { price: 699 };

    mocks.findOneAndUpdate.mockResolvedValue({
      ...product,
      ...update,
    });

    const response = await PUT(
      request('PUT', adminToken, update),
      context(),
    );

    expect(response.status).toBe(200);

    expect(mocks.findOneAndUpdate).toHaveBeenCalledWith(
      { originalId: product.originalId },
      { $set: update },
      {
        new: true,
        runValidators: true,
      },
    );
  });

  it.each([
    {},
    { price: -10 },
    { amount: 1.5 },
    { originalId: 'modified-id' },
    { $set: { price: 0 } },
    { $inc: { amount: 100 } },
    { $unset: { title: 1 } },
    { unknownField: true },
  ])('rejects invalid update %j', async (input) => {
    const response = await PUT(
      request('PUT', adminToken, input),
      context(),
    );

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it('returns 404 for a missing product', async () => {
    mocks.findOneAndUpdate.mockResolvedValue(null);

    const response = await PUT(
      request('PUT', adminToken, { price: 50 }),
      context(),
    );

    expect(response.status).toBe(404);
  });

  it('returns a generic database error', async () => {
    mocks.findOneAndUpdate.mockRejectedValue(
      new Error('Private database information'),
    );

    const response = await PUT(
      request('PUT', adminToken, { price: 50 }),
      context(),
    );

    expect(response.status).toBe(500);

    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });
  });
});

describe('DELETE individual product', () => {
  it('allows administrator deletion', async () => {
    mocks.findOneAndDelete.mockResolvedValue(product);

    const response = await DELETE(
      request('DELETE', adminToken),
      context(),
    );

    expect(response.status).toBe(200);

    expect(await response.json()).toEqual({
      success: true,
    });

    expect(mocks.findOneAndDelete).toHaveBeenCalledWith({
      originalId: product.originalId,
    });
  });

  it('returns 404 for a missing product', async () => {
    mocks.findOneAndDelete.mockResolvedValue(null);

    const response = await DELETE(
      request('DELETE', adminToken),
      context(),
    );

    expect(response.status).toBe(404);
  });

  it('handles deletion failure safely', async () => {
    mocks.findOneAndDelete.mockRejectedValue(
      new Error('Internal database error'),
    );

    const response = await DELETE(
      request('DELETE', adminToken),
      context(),
    );

    expect(response.status).toBe(500);

    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });
  });
});
