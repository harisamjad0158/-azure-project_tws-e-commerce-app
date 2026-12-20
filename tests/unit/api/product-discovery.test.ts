import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  aggregate: vi.fn(),
  find: vi.fn(),
  sort: vi.fn(),
  limit: vi.fn(),
  findOne: vi.fn(),
  findById: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  default: mocks.connect,
}));

vi.mock('@/lib/models/product', () => ({
  default: {
    aggregate: mocks.aggregate,
    find: mocks.find,
    findOne: mocks.findOne,
    findById: mocks.findById,
  },
}));

import {
  GET as getFeatured,
} from '@/app/api/products/featured/route';

import {
  GET as getBooks,
} from '@/app/api/products/books/route';

import {
  GET as getSingle,
} from '@/app/api/singleProduct/[slug]/route';

const product = {
  originalId: 'product-001',
  title: 'Test Product',
  price: 99,
  rating: 4.5,
  sales: 20,
};

const objectId = '507f1f77bcf86cd799439011';

function featuredRequest(category?: string) {
  const url = new URL(
    'http://localhost/api/products/featured',
  );

  if (category !== undefined) {
    url.searchParams.set('category', category);
  }

  return new NextRequest(url);
}

function singleRequest(slug: string) {
  return getSingle(
    new Request('http://localhost/api/singleProduct/test'),
    { params: Promise.resolve({ slug }) },
  );
}

beforeEach(() => {
  vi.resetAllMocks();

  mocks.connect.mockResolvedValue(undefined);
  mocks.aggregate.mockResolvedValue([product]);

  mocks.find.mockReturnValue({
    sort: mocks.sort,
  });

  mocks.sort.mockReturnValue({
    limit: mocks.limit,
  });

  mocks.limit.mockResolvedValue([product]);
  mocks.findOne.mockResolvedValue(product);
  mocks.findById.mockResolvedValue(product);
});

describe('Featured products API', () => {
  it('uses gadgets as the default category', async () => {
    const response = await getFeatured(featuredRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([product]);

    expect(mocks.aggregate.mock.calls[0][0][0])
      .toEqual({
        $match: { shop_category: 'gadgets' },
      });
  });

  it.each([
    ['electronics', 'gadgets'],
    ['gadgets', 'gadgets'],
    ['medicine', 'medicine'],
    ['grocery', 'grocery'],
    ['clothing', 'clothing'],
    ['furniture', 'furniture'],
    ['books', 'books'],
    ['beauty', 'makeup'],
    ['makeup', 'makeup'],
    ['bags', 'bags'],
    ['snacks', 'grocery'],
    ['bakery', 'bakery'],
  ])('maps %s to %s', async (input, expected) => {
    const response = await getFeatured(
      featuredRequest(input),
    );

    expect(response.status).toBe(200);

    expect(mocks.aggregate.mock.calls[0][0][0])
      .toEqual({
        $match: { shop_category: expected },
      });
  });

  it('supports all categories', async () => {
    const response = await getFeatured(
      featuredRequest('all'),
    );

    expect(response.status).toBe(200);

    expect(mocks.aggregate.mock.calls[0][0][0])
      .toEqual({ $match: {} });
  });

  it('supports additional valid categories', async () => {
    const response = await getFeatured(
      featuredRequest('sports'),
    );

    expect(response.status).toBe(200);

    expect(mocks.aggregate.mock.calls[0][0][0])
      .toEqual({
        $match: { shop_category: 'sports' },
      });
  });

  it('handles constructor as a literal category', async () => {
    const response = await getFeatured(
      featuredRequest('constructor'),
    );

    expect(response.status).toBe(200);

    expect(mocks.aggregate.mock.calls[0][0][0])
      .toEqual({
        $match: { shop_category: 'constructor' },
      });
  });

  it.each([
    '__proto__',
    '$where',
    '{"$ne":null}',
    '   ',
    'x'.repeat(101),
  ])('rejects invalid category %s', async (category) => {
    const response = await getFeatured(
      featuredRequest(category),
    );

    expect(response.status).toBe(400);
    expect(mocks.connect).not.toHaveBeenCalled();
    expect(mocks.aggregate).not.toHaveBeenCalled();
  });

  it('uses rating and sales to configure ranking', async () => {
    await getFeatured(featuredRequest());

    expect(mocks.aggregate).toHaveBeenCalledWith([
      { $match: { shop_category: 'gadgets' } },
      {
        $addFields: {
          score: {
            $multiply: [
              { $ifNull: ['$rating', 0] },
              {
                $add: [
                  { $ifNull: ['$sales', 0] },
                  1,
                ],
              },
            ],
          },
        },
      },
      { $sort: { score: -1, _id: 1 } },
      { $limit: 8 },
    ]);
  });

  it('returns an empty result safely', async () => {
    mocks.aggregate.mockResolvedValue([]);

    const response = await getFeatured(featuredRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  it('handles database connection failure', async () => {
    mocks.connect.mockRejectedValue(
      new Error('Private connection details'),
    );

    const response = await getFeatured(featuredRequest());

    expect(response.status).toBe(500);
    expect(mocks.aggregate).not.toHaveBeenCalled();
  });

  it('does not disclose aggregation errors', async () => {
    mocks.aggregate.mockRejectedValue(
      new Error('Private database details'),
    );

    const response = await getFeatured(featuredRequest());

    expect(response.status).toBe(500);

    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });
  });
});

describe('Books API', () => {
  it('returns the latest ten books', async () => {
    const response = await getBooks();

    expect(response.status).toBe(200);

    expect(await response.json()).toEqual({
      products: [product],
    });

    expect(mocks.find).toHaveBeenCalledWith({
      shop_category: 'books',
    });

    expect(mocks.sort).toHaveBeenCalledWith({
      createdAt: -1,
      _id: 1,
    });

    expect(mocks.limit).toHaveBeenCalledWith(10);
  });

  it('returns an empty book collection', async () => {
    mocks.limit.mockResolvedValue([]);

    const response = await getBooks();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      products: [],
    });
  });

  it('handles connection failure', async () => {
    mocks.connect.mockRejectedValue(
      new Error('Connection failed'),
    );

    const response = await getBooks();

    expect(response.status).toBe(500);
    expect(mocks.find).not.toHaveBeenCalled();
  });

  it('does not expose database query errors', async () => {
    mocks.limit.mockRejectedValue(
      new Error('Private query details'),
    );

    const response = await getBooks();

    expect(response.status).toBe(500);

    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });
  });
});

describe('Single product API', () => {
  it('finds a product by original identifier', async () => {
    const response = await singleRequest('product-001');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(product);

    expect(mocks.findOne).toHaveBeenCalledWith({
      originalId: 'product-001',
    });

    expect(mocks.findById).not.toHaveBeenCalled();
  });

  it('prioritizes original identifiers over ObjectIds', async () => {
    const response = await singleRequest(objectId);

    expect(response.status).toBe(200);
    expect(mocks.findById).not.toHaveBeenCalled();
  });

  it('supports valid MongoDB ObjectId fallback', async () => {
    mocks.findOne.mockResolvedValue(null);

    const response = await singleRequest(objectId);

    expect(response.status).toBe(200);
    expect(mocks.findById).toHaveBeenCalledWith(objectId);
  });

  it('does not use ObjectId lookup for ordinary slugs', async () => {
    mocks.findOne.mockResolvedValue(null);

    const response = await singleRequest('missing-product');

    expect(response.status).toBe(404);
    expect(mocks.findById).not.toHaveBeenCalled();
  });

  it('returns 404 when both lookups fail', async () => {
    mocks.findOne.mockResolvedValue(null);
    mocks.findById.mockResolvedValue(null);

    const response = await singleRequest(objectId);

    expect(response.status).toBe(404);
  });

  it.each(['', '   ', 'x'.repeat(201)])(
    'rejects invalid product identifiers',
    async (slug) => {
      const response = await singleRequest(slug);

      expect(response.status).toBe(400);
      expect(mocks.connect).not.toHaveBeenCalled();
      expect(mocks.findOne).not.toHaveBeenCalled();
    },
  );

  it('treats operator-like identifiers as literal strings', async () => {
    const slug = '{"$ne":null}';

    await singleRequest(slug);

    expect(mocks.findOne).toHaveBeenCalledWith({
      originalId: slug,
    });
  });

  it('handles database connection failures', async () => {
    mocks.connect.mockRejectedValue(
      new Error('Private connection details'),
    );

    const response = await singleRequest('product-001');

    expect(response.status).toBe(500);
    expect(mocks.findOne).not.toHaveBeenCalled();
  });

  it('handles original identifier lookup failures', async () => {
    mocks.findOne.mockRejectedValue(
      new Error('Private database details'),
    );

    const response = await singleRequest('product-001');

    expect(response.status).toBe(500);

    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });
  });

  it('handles ObjectId lookup failures', async () => {
    mocks.findOne.mockResolvedValue(null);

    mocks.findById.mockRejectedValue(
      new Error('Private ObjectId details'),
    );

    const response = await singleRequest(objectId);

    expect(response.status).toBe(500);
  });
});
