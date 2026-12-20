import { describe, it, expect } from 'vitest';

import {
  productCreateSchema,
  productUpdateSchema,
  productQuerySchema,
  escapeRegex,
} from '@/lib/validation/product';

const validProduct = {
  originalId: 'product-001',
  title: 'Test Product',
  description: 'Product description',
  price: 19.99,
  amount: 10,
  shop_category: 'gadgets',
};

describe('Product creation', () => {
  it('accepts a valid product', () => {
    expect(productCreateSchema.parse(validProduct))
      .toEqual(validProduct);
  });

  it.each([
    'originalId',
    'title',
    'description',
    'price',
    'amount',
    'shop_category',
  ] as const)('rejects missing %s', (field) => {
    const input = { ...validProduct };
    Reflect.deleteProperty(input, field);

    expect(productCreateSchema.safeParse(input).success)
      .toBe(false);
  });

  it.each(['', '   ', 'x'.repeat(201)])(
    'rejects invalid title',
    (title) => {
      expect(productCreateSchema.safeParse({
        ...validProduct, title,
      }).success).toBe(false);
    },
  );

  it.each([-1, NaN, Infinity, -Infinity, '10', null])(
    'rejects invalid price: %s',
    (price) => {
      expect(productCreateSchema.safeParse({
        ...validProduct, price,
      }).success).toBe(false);
    },
  );

  it.each([-1, 1.5, NaN, Infinity, '10'])(
    'rejects invalid stock: %s',
    (amount) => {
      expect(productCreateSchema.safeParse({
        ...validProduct, amount,
      }).success).toBe(false);
    },
  );

  it.each([-1, 5.1, 10, NaN])(
    'rejects invalid rating: %s',
    (rating) => {
      expect(productCreateSchema.safeParse({
        ...validProduct, rating,
      }).success).toBe(false);
    },
  );

  it.each([0, 5])(
    'accepts rating boundary: %s',
    (rating) => {
      expect(productCreateSchema.safeParse({
        ...validProduct, rating,
      }).success).toBe(true);
    },
  );

  it('accepts zero price and stock', () => {
    expect(productCreateSchema.safeParse({
      ...validProduct, price: 0, amount: 0,
    }).success).toBe(true);
  });

  it('trims product title', () => {
    expect(productCreateSchema.parse({
      ...validProduct, title: ' Laptop ',
    }).title).toBe('Laptop');
  });

  it.each([
    { unexpectedField: true },
    { $set: { price: 0 } },
    { $where: 'invalid' },
    { description: 'x'.repeat(10001) },
    { categories: [123] },
    { image: Array(31).fill('/test.png') },
    { oldPrice: -1 },
    { sales: -1 },
    { colors: [123] },
    { sizes: [null] },
  ])('rejects invalid payload %j', (input) => {
    expect(productCreateSchema.safeParse({
      ...validProduct, ...input,
    }).success).toBe(false);
  });
});

describe('Product updates', () => {
  it.each([
    { price: 25 },
    { amount: 0 },
    { title: 'Updated product' },
    { rating: 5 },
  ])('accepts valid update %j', (input) => {
    expect(productUpdateSchema.safeParse(input).success)
      .toBe(true);
  });

  it.each([
    {},
    { originalId: 'changed-id' },
    { price: -10 },
    { amount: -1 },
    { title: '' },
    { $set: { price: 0 } },
    { $unset: { title: 1 } },
    { $inc: { amount: 10 } },
    { $rename: { title: 'name' } },
  ])('rejects invalid update %j', (input) => {
    expect(productUpdateSchema.safeParse(input).success)
      .toBe(false);
  });
});

describe('Product queries', () => {
  it('provides safe defaults', () => {
    expect(productQuerySchema.parse({}))
      .toMatchObject({
        page: 1,
        limit: 10,
        sort: 'createdAt:desc',
      });
  });

  it('converts numeric query strings', () => {
    expect(productQuerySchema.parse({
      page: '2', limit: '20',
    })).toMatchObject({
      page: 2, limit: 20,
    });
  });

  it.each(['0', '-1', '1.5', 'abc', '10001'])(
    'rejects invalid page: %s',
    (page) => {
      expect(productQuerySchema.safeParse({ page }).success)
        .toBe(false);
    },
  );

  it.each(['0', '-1', '1.5', 'abc', '101'])(
    'rejects invalid limit: %s',
    (limit) => {
      expect(productQuerySchema.safeParse({ limit }).success)
        .toBe(false);
    },
  );

  it('accepts maximum page size', () => {
    expect(productQuerySchema.parse({
      limit: '100',
    }).limit).toBe(100);
  });

  it('accepts a valid price range', () => {
    expect(productQuerySchema.parse({
      minPrice: '10',
      maxPrice: '100',
    })).toMatchObject({
      minPrice: 10,
      maxPrice: 100,
    });
  });

  it('rejects reversed price range', () => {
    expect(productQuerySchema.safeParse({
      minPrice: '100',
      maxPrice: '10',
    }).success).toBe(false);
  });

  it.each(['-1', 'NaN', 'Infinity', 'abc', true, [], '  '])(
    'rejects invalid price filter: %j',
    (minPrice) => {
      expect(productQuerySchema.safeParse({
        minPrice,
      }).success).toBe(false);
    },
  );

  it('accepts empty price filters', () => {
    const result = productQuerySchema.parse({
      minPrice: '', maxPrice: '',
    });

    expect(result.minPrice).toBeUndefined();
    expect(result.maxPrice).toBeUndefined();
  });

  it.each([
    'createdAt:asc',
    'createdAt:desc',
    'price:asc',
    'price:desc',
    'rating:asc',
    'rating:desc',
    'title:asc',
    'title:desc',
    'sales:asc',
    'sales:desc',
  ])('accepts approved sort: %s', (sort) => {
    expect(productQuerySchema.safeParse({ sort }).success)
      .toBe(true);
  });

  it.each([
    '$where:asc',
    'password:desc',
    'price:invalid',
    'unknown:asc',
  ])('rejects invalid sort: %s', (sort) => {
    expect(productQuerySchema.safeParse({ sort }).success)
      .toBe(false);
  });

  it('rejects excessive search length', () => {
    expect(productQuerySchema.safeParse({
      search: 'x'.repeat(201),
    }).success).toBe(false);
  });
});

describe('Safe search expressions', () => {
  it.each([
    '.*',
    '(a+)+$',
    '[abc]',
    'a|b',
    '^start',
    'file.txt',
    '\\',
    'hello?',
    '{2,5}',
  ])('escapes regex syntax: %s', (input) => {
    const regex = new RegExp(
      `^${escapeRegex(input)}$`,
    );

    expect(regex.test(input)).toBe(true);
    expect(regex.test('unrelated')).toBe(false);
  });

  it('preserves ordinary text', () => {
    expect(escapeRegex('Laptop')).toBe('Laptop');
  });

  it('preserves empty text', () => {
    expect(escapeRegex('')).toBe('');
  });
});
