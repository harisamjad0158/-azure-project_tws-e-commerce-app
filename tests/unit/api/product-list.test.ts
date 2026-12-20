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
  find: vi.fn(),
  sort: vi.fn(),
  skip: vi.fn(),
  limit: vi.fn(),
  countDocuments: vi.fn(),
  create: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  default: mocks.connect,
}));

vi.mock('@/lib/models/product', () => ({
  default: {
    find: mocks.find,
    countDocuments: mocks.countDocuments,
    create: mocks.create,
  },
}));

import { GET, POST } from '@/app/api/products/route';
import { generateToken } from '@/lib/auth/utils';

const TEST_SECRET = randomBytes(32).toString('hex');

const product = {
  originalId: 'product-001',
  title: 'Test Laptop',
  description: 'Laptop description',
  price: 799,
  amount: 10,
  shop_category: 'gadgets',
};

let adminToken: string;
let userToken: string;

function getRequest(query = '') {
  return new NextRequest(
    `http://localhost/api/products${query}`,
  );
}

function postRequest(
  body: unknown,
  token?: string,
) {
  const headers = new Headers({
    'content-type': 'application/json',
  });

  if (token) {
    headers.set('authorization', `Bearer ${token}`);
  }

  return new NextRequest(
    'http://localhost/api/products',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    },
  );
}

function expectNoDatabaseAccess() {
  expect(mocks.connect).not.toHaveBeenCalled();
  expect(mocks.find).not.toHaveBeenCalled();
  expect(mocks.countDocuments).not.toHaveBeenCalled();
  expect(mocks.create).not.toHaveBeenCalled();
}

beforeEach(async () => {
  vi.resetAllMocks();

  vi.stubEnv('JWT_SECRET', TEST_SECRET);

  vi.spyOn(console, 'error')
    .mockImplementation(() => {});

  mocks.connect.mockResolvedValue(undefined);

  mocks.find.mockReturnValue({
    sort: mocks.sort,
  });

  mocks.sort.mockReturnValue({
    skip: mocks.skip,
  });

  mocks.skip.mockReturnValue({
    limit: mocks.limit,
  });

  mocks.limit.mockResolvedValue([product]);

  mocks.countDocuments.mockResolvedValue(1);

  mocks.create.mockResolvedValue(product);

  adminToken = await generateToken({
    userId: 'admin-001',
    role: 'admin',
  });

  userToken = await generateToken({
    userId: 'user-001',
    role: 'user',
  });
});

describe('Product listing and pagination', () => {
  it('returns products with default pagination', async () => {
    const response = await GET(getRequest());

    expect(response.status).toBe(200);

    expect(await response.json()).toEqual({
      products: [product],
      pagination: {
        total: 1,
        page: 1,
        limit: 10,
        pages: 1,
      },
    });

    expect(mocks.find).toHaveBeenCalledWith({});
    expect(mocks.skip).toHaveBeenCalledWith(0);
    expect(mocks.limit).toHaveBeenCalledWith(10);
  });

  it('calculates pagination correctly', async () => {
    mocks.countDocuments.mockResolvedValue(55);

    const response = await GET(
      getRequest('?page=3&limit=20'),
    );

    expect(response.status).toBe(200);

    expect((await response.json()).pagination)
      .toEqual({
        total: 55,
        page: 3,
        limit: 20,
        pages: 3,
      });

    expect(mocks.skip).toHaveBeenCalledWith(40);
    expect(mocks.limit).toHaveBeenCalledWith(20);
  });

  it('returns an empty result safely', async () => {
    mocks.limit.mockResolvedValue([]);
    mocks.countDocuments.mockResolvedValue(0);

    const response = await GET(getRequest());

    expect(response.status).toBe(200);

    expect(await response.json()).toEqual({
      products: [],
      pagination: {
        total: 0,
        page: 1,
        limit: 10,
        pages: 0,
      },
    });
  });

  it.each([
    '?page=0',
    '?page=-1',
    '?page=1.5',
    '?page=abc',
    '?page=10001',
    '?limit=0',
    '?limit=-1',
    '?limit=101',
    '?limit=abc',
  ])('rejects invalid pagination %s', async (query) => {
    const response = await GET(getRequest(query));

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it('accepts maximum page size', async () => {
    const response = await GET(
      getRequest('?limit=100'),
    );

    expect(response.status).toBe(200);
    expect(mocks.limit).toHaveBeenCalledWith(100);
  });
});

describe('Product search and filtering', () => {
  it('searches title and description', async () => {
    const response = await GET(
      getRequest('?search=Laptop'),
    );

    expect(response.status).toBe(200);

    expect(mocks.find).toHaveBeenCalledWith({
      $or: [
        { title: /Laptop/i },
        { description: /Laptop/i },
      ],
    });
  });

  it.each([
    '.*',
    '(a+)+$',
    '[abc]',
    'a|b',
    '^start',
    'file.txt',
  ])('treats regex syntax literally: %s', async (input) => {
    const response = await GET(
      getRequest(
        `?search=${encodeURIComponent(input)}`,
      ),
    );

    expect(response.status).toBe(200);

    const query = mocks.find.mock.calls[0][0];

    const regex = query.$or[0].title as RegExp;

    expect(regex.test(input)).toBe(true);
    expect(regex.test('unrelated')).toBe(false);
  });

  it('rejects excessive search length', async () => {
    const response = await GET(
      getRequest(`?search=${'x'.repeat(201)}`),
    );

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it('filters by shop category', async () => {
    const response = await GET(
      getRequest('?shop_category=gadgets'),
    );

    expect(response.status).toBe(200);

    expect(mocks.find).toHaveBeenCalledWith({
      shop_category: 'gadgets',
    });
  });

  it('filters by multiple categories', async () => {
    const response = await GET(
      getRequest('?categories=laptops,phones'),
    );

    expect(response.status).toBe(200);

    expect(mocks.find).toHaveBeenCalledWith({
      categories: {
        $in: ['laptops', 'phones'],
      },
    });
  });

  it('removes empty category entries', async () => {
    const response = await GET(
      getRequest('?categories=laptops,,phones,'),
    );

    expect(response.status).toBe(200);

    expect(mocks.find).toHaveBeenCalledWith({
      categories: {
        $in: ['laptops', 'phones'],
      },
    });
  });

  it('ignores empty category filters', async () => {
    const response = await GET(
      getRequest('?categories=,,,'),
    );

    expect(response.status).toBe(200);
    expect(mocks.find).toHaveBeenCalledWith({});
  });

  it('filters by minimum price', async () => {
    const response = await GET(
      getRequest('?minPrice=100'),
    );

    expect(response.status).toBe(200);

    expect(mocks.find).toHaveBeenCalledWith({
      price: { $gte: 100 },
    });
  });

  it('filters by maximum price', async () => {
    const response = await GET(
      getRequest('?maxPrice=1000'),
    );

    expect(response.status).toBe(200);

    expect(mocks.find).toHaveBeenCalledWith({
      price: { $lte: 1000 },
    });
  });

  it('filters by a complete price range', async () => {
    const response = await GET(
      getRequest('?minPrice=0&maxPrice=1000'),
    );

    expect(response.status).toBe(200);

    expect(mocks.find).toHaveBeenCalledWith({
      price: {
        $gte: 0,
        $lte: 1000,
      },
    });
  });

  it('ignores empty price filters', async () => {
    const response = await GET(
      getRequest('?minPrice=&maxPrice='),
    );

    expect(response.status).toBe(200);
    expect(mocks.find).toHaveBeenCalledWith({});
  });

  it.each([
    '?minPrice=-1',
    '?maxPrice=-1',
    '?minPrice=abc',
    '?maxPrice=Infinity',
    '?minPrice=100&maxPrice=10',
  ])('rejects invalid price filters %s', async (query) => {
    const response = await GET(getRequest(query));

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it('combines multiple filters', async () => {
    const response = await GET(
      getRequest(
        '?search=Laptop&shop_category=gadgets' +
        '&categories=laptops&minPrice=100&maxPrice=1000',
      ),
    );

    expect(response.status).toBe(200);

    const expectedQuery = {
      $or: [
        { title: /Laptop/i },
        { description: /Laptop/i },
      ],
      shop_category: 'gadgets',
      categories: {
        $in: ['laptops'],
      },
      price: {
        $gte: 100,
        $lte: 1000,
      },
    };

    expect(mocks.find)
      .toHaveBeenCalledWith(expectedQuery);

    expect(mocks.countDocuments)
      .toHaveBeenCalledWith(expectedQuery);
  });
});

describe('Product sorting', () => {
  it('uses deterministic default sorting', async () => {
    const response = await GET(getRequest());

    expect(response.status).toBe(200);

    expect(mocks.sort).toHaveBeenCalledWith({
      createdAt: -1,
      _id: 1,
    });
  });

  it.each([
    ['price:asc', 'price', 1],
    ['price:desc', 'price', -1],
    ['rating:desc', 'rating', -1],
    ['title:asc', 'title', 1],
    ['sales:desc', 'sales', -1],
    ['createdAt:asc', 'createdAt', 1],
  ] as const)(
    'accepts approved sorting %s',
    async (sort, field, direction) => {
      const response = await GET(
        getRequest(
          `?sort=${encodeURIComponent(sort)}`,
        ),
      );

      expect(response.status).toBe(200);

      expect(mocks.sort).toHaveBeenCalledWith({
        [field]: direction,
        _id: 1,
      });
    },
  );

  it.each([
    '$where:asc',
    'password:desc',
    'price:invalid',
    'unknown:asc',
  ])('rejects invalid sorting %s', async (sort) => {
    const response = await GET(
      getRequest(
        `?sort=${encodeURIComponent(sort)}`,
      ),
    );

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });
});

describe('Product listing database failures', () => {
  it('handles connection failure', async () => {
    mocks.connect.mockRejectedValue(
      new Error('Private connection details'),
    );

    const response = await GET(getRequest());

    expect(response.status).toBe(500);

    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });

    expect(mocks.find).not.toHaveBeenCalled();
  });

  it('handles product query failure', async () => {
    mocks.limit.mockRejectedValue(
      new Error('Private database details'),
    );

    const response = await GET(getRequest());

    expect(response.status).toBe(500);

    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });
  });

  it('handles count query failure', async () => {
    mocks.countDocuments.mockRejectedValue(
      new Error('Count failed'),
    );

    const response = await GET(getRequest());

    expect(response.status).toBe(500);
  });
});

describe('Product creation API', () => {
  it('allows administrator creation', async () => {
    const response = await POST(
      postRequest(product, adminToken),
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(product);

    expect(mocks.create)
      .toHaveBeenCalledWith(product);
  });

  it('rejects anonymous creation', async () => {
    const response = await POST(
      postRequest(product),
    );

    expect(response.status).toBe(401);
    expectNoDatabaseAccess();
  });

  it('rejects normal users', async () => {
    const response = await POST(
      postRequest(product, userToken),
    );

    expect(response.status).toBe(403);
    expectNoDatabaseAccess();
  });

  it('rejects malformed tokens', async () => {
    const response = await POST(
      postRequest(product, 'invalid-token'),
    );

    expect(response.status).toBe(401);
    expectNoDatabaseAccess();
  });

  it.each([
    { price: -1 },
    { amount: -1 },
    { amount: 1.5 },
    { title: '' },
    { originalId: '' },
    { unknownField: true },
    { $set: { price: 0 } },
  ])('rejects invalid payload %j', async (input) => {
    const response = await POST(
      postRequest(
        { ...product, ...input },
        adminToken,
      ),
    );

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it('rejects a null request body', async () => {
    const response = await POST(
      postRequest(null, adminToken),
    );

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it('rejects malformed JSON', async () => {
    const response = await POST(
      new NextRequest(
        'http://localhost/api/products',
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${adminToken}`,
            'content-type': 'application/json',
          },
          body: '{invalid',
        },
      ),
    );

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it('returns 409 for duplicate products', async () => {
    mocks.create.mockRejectedValue({
      code: 11000,
    });

    const response = await POST(
      postRequest(product, adminToken),
    );

    expect(response.status).toBe(409);
  });

  it('handles database validation errors', async () => {
    const error = new Error('Private validation details');
    error.name = 'ValidationError';

    mocks.create.mockRejectedValue(error);

    const response = await POST(
      postRequest(product, adminToken),
    );

    expect(response.status).toBe(400);

    expect(await response.json()).toEqual({
      error: 'Invalid product data',
    });
  });

  it('handles database connection failures', async () => {
    mocks.connect.mockRejectedValue(
      new Error('Connection unavailable'),
    );

    const response = await POST(
      postRequest(product, adminToken),
    );

    expect(response.status).toBe(500);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('does not expose internal database errors', async () => {
    mocks.create.mockRejectedValue(
      new Error('Private database information'),
    );

    const response = await POST(
      postRequest(product, adminToken),
    );

    expect(response.status).toBe(500);

    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });
  });
});

describe('Product color filtering', () => {
  it('filters by one color', async () => {
    const response = await GET(
      getRequest('?color=red'),
    );

    expect(response.status).toBe(200);

    expect(mocks.find).toHaveBeenCalledWith({
      colors: { $in: ['red'] },
    });
  });

  it('filters by multiple colors', async () => {
    const response = await GET(
      getRequest('?color=red,blue'),
    );

    expect(response.status).toBe(200);

    expect(mocks.find).toHaveBeenCalledWith({
      colors: { $in: ['red', 'blue'] },
    });
  });

  it('removes empty color entries', async () => {
    const response = await GET(
      getRequest('?color=red,,blue,'),
    );

    expect(response.status).toBe(200);

    expect(mocks.find).toHaveBeenCalledWith({
      colors: { $in: ['red', 'blue'] },
    });
  });

  it('ignores delimiter-only color filters', async () => {
    const response = await GET(
      getRequest('?color=,,,'),
    );

    expect(response.status).toBe(200);
    expect(mocks.find).toHaveBeenCalledWith({});
  });

  it('rejects excessive color filter length', async () => {
    const response = await GET(
      getRequest(`?color=${'x'.repeat(1001)}`),
    );

    expect(response.status).toBe(400);
    expectNoDatabaseAccess();
  });

  it('combines color and category filters', async () => {
    const response = await GET(
      getRequest(
        '?color=black&shop_category=gadgets',
      ),
    );

    expect(response.status).toBe(200);

    expect(mocks.find).toHaveBeenCalledWith({
      colors: { $in: ['black'] },
      shop_category: 'gadgets',
    });
  });
});
