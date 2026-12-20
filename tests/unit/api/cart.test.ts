import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import mongoose from 'mongoose';

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  cartFindOne: vi.fn(),
  cartFindOneAndDelete: vi.fn(),
  cartConstructor: vi.fn(),
  productFindOne: vi.fn(),
  productFind: vi.fn(),
  save: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  default: mocks.connect,
}));

vi.mock('@/lib/models/cart', () => {
  class MockCart {
    static findOne = mocks.cartFindOne;
    static findOneAndDelete = mocks.cartFindOneAndDelete;

    constructor(data: unknown) {
      return mocks.cartConstructor(data);
    }
  }

  return { default: MockCart };
});

vi.mock('@/lib/models/product', () => ({
  default: {
    findOne: mocks.productFindOne,
    find: mocks.productFind,
  },
}));

import {
  GET,
  POST,
  DELETE as CLEAR,
} from '@/app/api/cart/route';

import {
  PUT,
  DELETE as REMOVE,
} from '@/app/api/cart/[productId]/route';

import {
  generateToken,
} from '@/lib/auth/utils';

import {
  handleCartError,
} from '@/lib/commerce/cart-service';

const SECRET = randomBytes(32).toString('hex');

const USER = {
  userId: 'customer-001',
  role: 'user' as const,
};

const PRODUCT = {
  _id: 'database-product-001',
  originalId: 'product-001',
  title: 'Test Laptop',
  price: 799.99,
  amount: 10,
  image: ['/test.jpg'],
};

interface CartItem {
  product: string;
  quantity: number;
  price: number;
}

function makeCart(
  items: CartItem[] = [],
  user = USER.userId,
) {
  const cart = {
    user,
    items: items.map(item => ({ ...item })),
    total: 0,
    save: mocks.save,
    toObject() {
      return {
        user: this.user,
        items: this.items,
        total: this.total,
      };
    },
  };

  return cart;
}

let token: string;

function request(
  method: string,
  body?: unknown,
  authToken: string | null = token,
  rawBody?: string,
) {
  const headers = new Headers({
    'Content-Type': 'application/json',
  });

  if (authToken !== null) {
    headers.set(
      'Authorization',
      `Bearer ${authToken}`,
    );
  }

  return new NextRequest(
    'http://localhost:3000/api/cart',
    {
      method,
      headers,
      body: rawBody ??
        (body === undefined
          ? undefined
          : JSON.stringify(body)),
    },
  );
}

function context(productId = PRODUCT.originalId) {
  return {
    params: Promise.resolve({ productId }),
  };
}

function expectNoDatabaseAccess() {
  expect(mocks.connect).not.toHaveBeenCalled();
  expect(mocks.cartFindOne).not.toHaveBeenCalled();
  expect(mocks.productFindOne).not.toHaveBeenCalled();
  expect(mocks.cartFindOneAndDelete)
    .not.toHaveBeenCalled();
  expect(mocks.save).not.toHaveBeenCalled();
}

beforeEach(async () => {
  vi.resetAllMocks();

  vi.stubEnv('JWT_SECRET', SECRET);

  vi.spyOn(console, 'error')
    .mockImplementation(() => {});

  token = await generateToken(USER);

  mocks.connect.mockResolvedValue(undefined);
  mocks.save.mockResolvedValue(undefined);
  mocks.cartFindOne.mockResolvedValue(null);
  mocks.cartFindOneAndDelete.mockResolvedValue(null);
  mocks.productFindOne.mockResolvedValue(PRODUCT);
  mocks.productFind.mockResolvedValue([PRODUCT]);

  mocks.cartConstructor.mockImplementation(
    (data: { user: string; items: CartItem[] }) =>
      makeCart(data.items, data.user),
  );
});

describe('Cart authentication', () => {
  const endpoints = [
    {
      name: 'GET cart',
      run: (auth: string | null) =>
        GET(request('GET', undefined, auth)),
    },
    {
      name: 'POST cart',
      run: (auth: string | null) =>
        POST(request('POST', {
          productId: PRODUCT.originalId,
          quantity: 1,
        }, auth)),
    },
    {
      name: 'PUT cart item',
      run: (auth: string | null) =>
        PUT(
          request('PUT', { quantity: 2 }, auth),
          context(),
        ),
    },
    {
      name: 'DELETE cart item',
      run: (auth: string | null) =>
        REMOVE(
          request('DELETE', undefined, auth),
          context(),
        ),
    },
    {
      name: 'DELETE cart',
      run: (auth: string | null) =>
        CLEAR(request('DELETE', undefined, auth)),
    },
  ];

  it.each(endpoints)(
    '$name rejects anonymous access',
    async ({ run }) => {
      const response = await run(null);

      expect(response.status).toBe(401);
      expectNoDatabaseAccess();
    },
  );

  it.each(endpoints)(
    '$name rejects invalid tokens',
    async ({ run }) => {
      const response = await run('invalid-token');

      expect(response.status).toBe(401);
      expectNoDatabaseAccess();
    },
  );
});

describe('GET shopping cart', () => {
  it('returns an empty cart for a new customer', async () => {
    const response = await GET(request('GET'));

    expect(response.status).toBe(200);

    expect(await response.json()).toEqual({
      items: [],
      total: 0,
    });

    expect(mocks.cartFindOne).toHaveBeenCalledWith({
      user: USER.userId,
    });
  });

  it('returns populated product information', async () => {
    mocks.cartFindOne.mockResolvedValue(makeCart([
      {
        product: PRODUCT.originalId,
        quantity: 2,
        price: PRODUCT.price,
      },
    ]));

    const response = await GET(request('GET'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.total).toBe(1599.98);
    expect(body.items[0].product.title)
      .toBe(PRODUCT.title);

    expect(mocks.productFind).toHaveBeenCalledWith({
      originalId: {
        $in: [PRODUCT.originalId],
      },
    });

    expect(mocks.productFind).toHaveBeenCalledTimes(1);
  });

  it('handles products removed from the catalogue', async () => {
    mocks.cartFindOne.mockResolvedValue(makeCart([
      {
        product: 'deleted-product',
        quantity: 1,
        price: 10,
      },
    ]));

    mocks.productFind.mockResolvedValue([]);

    const response = await GET(request('GET'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.items[0].product).toBeNull();
  });

  it('does not query products for an empty cart', async () => {
    mocks.cartFindOne.mockResolvedValue(makeCart());

    const response = await GET(request('GET'));

    expect(response.status).toBe(200);
    expect(mocks.productFind).not.toHaveBeenCalled();
  });

  it('does not disclose internal database errors', async () => {
    mocks.connect.mockRejectedValue(
      new Error('Private database connection details'),
    );

    const response = await GET(request('GET'));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });
  });
});

describe('POST shopping cart', () => {
  const payload = {
    productId: PRODUCT.originalId,
    quantity: 2,
  };

  it('creates a cart for the authenticated customer', async () => {
    const response = await POST(
      request('POST', payload),
    );

    expect(response.status).toBe(200);

    expect(mocks.cartConstructor).toHaveBeenCalledWith({
      user: USER.userId,
      items: [],
      total: 0,
    });

    expect(mocks.save).toHaveBeenCalledTimes(1);
  });

  it('ignores a manipulated client price', async () => {
    const response = await POST(
      request('POST', {
        ...payload,
        price: 0.01,
      }),
    );

    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.items[0].price).toBe(PRODUCT.price);
    expect(body.total).toBe(1599.98);
  });

  it('replaces existing quantity and refreshes price', async () => {
    const cart = makeCart([
      {
        product: PRODUCT.originalId,
        quantity: 1,
        price: 0.01,
      },
    ]);

    mocks.cartFindOne.mockResolvedValue(cart);

    const response = await POST(
      request('POST', payload),
    );

    expect(response.status).toBe(200);
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0].quantity).toBe(2);
    expect(cart.items[0].price).toBe(PRODUCT.price);
    expect(cart.total).toBe(1599.98);
  });

  it.each([
    { productId: '' },
    { productId: ' ' },
    { productId: 'x'.repeat(201) },
    { productId: { $ne: null } },
    { quantity: 0 },
    { quantity: -1 },
    { quantity: 1.5 },
    { quantity: 101 },
    { quantity: '2' },
    { quantity: null },
    { price: -1 },
    { user: 'another-customer' },
    { role: 'admin' },
    { $set: { price: 0 } },
  ])('rejects invalid payload %j', async patch => {
    const response = await POST(
      request('POST', {
        ...payload,
        ...patch,
      }),
    );

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it('rejects malformed JSON', async () => {
    const response = await POST(
      request('POST', undefined, token, '{'),
    );

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it('rejects nonexistent products', async () => {
    mocks.productFindOne.mockResolvedValue(null);

    const response = await POST(
      request('POST', payload),
    );

    expect(response.status).toBe(404);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('rejects insufficient stock', async () => {
    const response = await POST(
      request('POST', {
        ...payload,
        quantity: 11,
      }),
    );

    expect(response.status).toBe(409);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('accepts the exact available stock', async () => {
    const response = await POST(
      request('POST', {
        ...payload,
        quantity: 10,
      }),
    );

    expect(response.status).toBe(200);
    expect(mocks.save).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid stored product prices', async () => {
    mocks.productFindOne.mockResolvedValue({
      ...PRODUCT,
      price: -1,
    });

    const response = await POST(
      request('POST', payload),
    );

    expect(response.status).toBe(409);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('rejects more than 100 distinct cart items', async () => {
    mocks.cartFindOne.mockResolvedValue(makeCart(
      Array.from({ length: 100 }, (_, index) => ({
        product: `existing-${index}`,
        quantity: 1,
        price: 10,
      })),
    ));

    const response = await POST(
      request('POST', payload),
    );

    expect(response.status).toBe(409);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('handles duplicate cart creation conflicts', async () => {
    mocks.save.mockRejectedValue({ code: 11000 });

    const response = await POST(
      request('POST', payload),
    );

    expect(response.status).toBe(409);
  });

  it('handles database save failures safely', async () => {
    mocks.save.mockRejectedValue(
      new Error('Internal database failure'),
    );

    const response = await POST(
      request('POST', payload),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });
  });
});

describe('PUT cart quantity', () => {
  function existingCart() {
    const cart = makeCart([
      {
        product: PRODUCT.originalId,
        quantity: 1,
        price: 0.01,
      },
    ]);

    mocks.cartFindOne.mockResolvedValue(cart);

    return cart;
  }

  it('updates quantity using the database price', async () => {
    const cart = existingCart();

    const response = await PUT(
      request('PUT', { quantity: 3 }),
      context(),
    );

    expect(response.status).toBe(200);
    expect(cart.items[0].quantity).toBe(3);
    expect(cart.items[0].price).toBe(PRODUCT.price);
    expect(cart.total).toBe(2399.97);

    expect(mocks.cartFindOne).toHaveBeenCalledWith({
      user: USER.userId,
    });
  });

  it.each([
    {},
    { quantity: 0 },
    { quantity: -1 },
    { quantity: 1.5 },
    { quantity: 101 },
    { quantity: '2' },
    { quantity: 2, price: 0.01 },
    { quantity: 2, user: 'another-user' },
    { $inc: { quantity: 100 } },
  ])('rejects invalid quantity payload %j', async body => {
    const response = await PUT(
      request('PUT', body),
      context(),
    );

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it.each(['', ' ', 'x'.repeat(201)])(
    'rejects invalid product ID',
    async id => {
      const response = await PUT(
        request('PUT', { quantity: 2 }),
        context(id),
      );

      expect(response.status).toBe(400);
      expectNoDatabaseAccess();
    },
  );

  it('returns 404 for a missing cart', async () => {
    const response = await PUT(
      request('PUT', { quantity: 2 }),
      context(),
    );

    expect(response.status).toBe(404);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('returns 404 for a missing cart item', async () => {
    mocks.cartFindOne.mockResolvedValue(makeCart());

    const response = await PUT(
      request('PUT', { quantity: 2 }),
      context(),
    );

    expect(response.status).toBe(404);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('returns 404 for a deleted product', async () => {
    existingCart();

    mocks.productFindOne.mockResolvedValue(null);

    const response = await PUT(
      request('PUT', { quantity: 2 }),
      context(),
    );

    expect(response.status).toBe(404);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('rejects quantities exceeding inventory', async () => {
    const cart = existingCart();

    const response = await PUT(
      request('PUT', { quantity: 11 }),
      context(),
    );

    expect(response.status).toBe(409);
    expect(cart.items[0].quantity).toBe(1);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('rejects invalid database prices', async () => {
    existingCart();

    mocks.productFindOne.mockResolvedValue({
      ...PRODUCT,
      price: Infinity,
    });

    const response = await PUT(
      request('PUT', { quantity: 2 }),
      context(),
    );

    expect(response.status).toBe(409);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('handles database failures safely', async () => {
    existingCart();

    mocks.save.mockRejectedValue(
      new Error('Private database details'),
    );

    const response = await PUT(
      request('PUT', { quantity: 2 }),
      context(),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });
  });
});

describe('DELETE individual cart item', () => {
  it('removes only the requested item', async () => {
    const cart = makeCart([
      {
        product: PRODUCT.originalId,
        quantity: 2,
        price: PRODUCT.price,
      },
      {
        product: 'product-002',
        quantity: 3,
        price: 10,
      },
    ]);

    mocks.cartFindOne.mockResolvedValue(cart);

    const response = await REMOVE(
      request('DELETE'),
      context(),
    );

    expect(response.status).toBe(200);
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0].product).toBe('product-002');
    expect(cart.total).toBe(30);
    expect(mocks.save).toHaveBeenCalledTimes(1);

    expect(mocks.cartFindOne).toHaveBeenCalledWith({
      user: USER.userId,
    });
  });

  it('returns zero total after removing the last item', async () => {
    const cart = makeCart([
      {
        product: PRODUCT.originalId,
        quantity: 1,
        price: PRODUCT.price,
      },
    ]);

    mocks.cartFindOne.mockResolvedValue(cart);

    const response = await REMOVE(
      request('DELETE'),
      context(),
    );

    expect(response.status).toBe(200);
    expect(cart.items).toEqual([]);
    expect(cart.total).toBe(0);
  });

  it('handles an already absent item idempotently', async () => {
    mocks.cartFindOne.mockResolvedValue(makeCart());

    const response = await REMOVE(
      request('DELETE'),
      context(),
    );

    expect(response.status).toBe(200);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('returns 404 for a missing cart', async () => {
    const response = await REMOVE(
      request('DELETE'),
      context(),
    );

    expect(response.status).toBe(404);
  });

  it.each(['', ' ', 'x'.repeat(201)])(
    'rejects invalid identifiers',
    async id => {
      const response = await REMOVE(
        request('DELETE'),
        context(id),
      );

      expect(response.status).toBe(400);
      expectNoDatabaseAccess();
    },
  );

  it('handles database failures safely', async () => {
    mocks.cartFindOne.mockRejectedValue(
      new Error('Database failure'),
    );

    const response = await REMOVE(
      request('DELETE'),
      context(),
    );

    expect(response.status).toBe(500);
  });
});

describe('DELETE entire cart', () => {
  it('clears only the authenticated customer cart', async () => {
    const response = await CLEAR(request('DELETE'));

    expect(response.status).toBe(200);

    expect(await response.json()).toEqual({
      success: true,
    });

    expect(mocks.cartFindOneAndDelete)
      .toHaveBeenCalledWith({
        user: USER.userId,
      });
  });

  it('handles database failures safely', async () => {
    mocks.cartFindOneAndDelete.mockRejectedValue(
      new Error('Database failure'),
    );

    const response = await CLEAR(request('DELETE'));

    expect(response.status).toBe(500);
  });
});

describe('Cart error handling', () => {
  it('maps optimistic concurrency conflicts to 409', async () => {
    const error = Object.create(
      mongoose.Error.VersionError.prototype,
    );

    const response = handleCartError(error);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: 'Cart changed. Refresh and retry.',
    });
  });

  it('maps duplicate-key errors to 409', () => {
    expect(
      handleCartError({ code: 11000 }).status,
    ).toBe(409);
  });

  it('maps database validation errors to 400', () => {
    expect(handleCartError(
      new mongoose.Error.ValidationError(),
    ).status).toBe(400);
  });

  it.each([
    null,
    undefined,
    'private error',
    { code: 12345 },
    new Error('Internal details'),
  ])('handles unexpected errors safely', async error => {
    const response = handleCartError(error);

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });
  });
});
