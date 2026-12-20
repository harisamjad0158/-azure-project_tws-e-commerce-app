import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  buildProductQuery,
} from '@/lib/validation/product-query';

import {
  productQuerySchema,
} from '@/lib/validation/product';

describe('Frontend product query compatibility', () => {
  it('creates valid default query parameters', () => {
    const query = buildProductQuery({}, 'gadgets');

    expect(query).toEqual({
      page: '1',
      shop_category: 'gadgets',
    });

    expect(
      productQuerySchema.safeParse(query).success,
    ).toBe(true);
  });

  it('omits empty optional parameters', () => {
    const query = buildProductQuery({
      q: '',
      sort: '',
      order: '',
      color: '',
      minPrice: '',
      maxPrice: '',
    }, 'gadgets');

    expect(query).toEqual({
      page: '1',
      shop_category: 'gadgets',
    });
  });

  it('converts frontend q into API search', () => {
    const query = buildProductQuery({
      q: ' Laptop ',
    }, 'gadgets');

    expect(query.search).toBe('Laptop');
    expect(query).not.toHaveProperty('q');
  });

  it('preserves search special characters', () => {
    const query = buildProductQuery({
      q: 'C++ & Python',
    }, 'books');

    expect(query.search).toBe('C++ & Python');
  });

  it.each([
    ['title', 'asc'],
    ['title', 'desc'],
    ['price', 'asc'],
    ['price', 'desc'],
    ['rating', 'desc'],
    ['sales', 'desc'],
    ['createdAt', 'desc'],
  ])('normalizes sorting %s %s', (sort, order) => {
    const query = buildProductQuery({
      sort,
      order,
    }, 'gadgets');

    expect(query.sort).toBe(`${sort}:${order}`);

    expect(
      productQuerySchema.safeParse(query).success,
    ).toBe(true);
  });

  it('maps legacy popularity sorting', () => {
    const query = buildProductQuery({
      sort: 'popularity',
    }, 'gadgets');

    expect(query.sort).toBe('rating:desc');
  });

  it('omits incomplete sorting parameters', () => {
    const query = buildProductQuery({
      sort: 'price',
    }, 'gadgets');

    expect(query).not.toHaveProperty('sort');
  });

  it('preserves pagination', () => {
    const query = buildProductQuery({
      page: '3',
    }, 'gadgets');

    expect(query.page).toBe('3');
  });

  it('preserves category filters', () => {
    const query = buildProductQuery(
      {},
      'gadgets',
      'laptops',
    );

    expect(query.categories).toBe('laptops');
  });

  it('omits empty category filters', () => {
    const query = buildProductQuery(
      {},
      'gadgets',
      ' ',
    );

    expect(query).not.toHaveProperty('categories');
  });

  it('preserves color filters', () => {
    const query = buildProductQuery({
      color: 'red,blue',
    }, 'clothing');

    expect(query.color).toBe('red,blue');

    expect(
      productQuerySchema.safeParse(query).success,
    ).toBe(true);
  });

  it('preserves zero as a valid minimum price', () => {
    const query = buildProductQuery({
      minPrice: '0',
      maxPrice: '100',
    }, 'gadgets');

    expect(query.minPrice).toBe('0');
    expect(query.maxPrice).toBe('100');
  });

  it('supports combined filters', () => {
    const query = buildProductQuery({
      page: '2',
      q: 'Laptop',
      sort: 'price',
      order: 'asc',
      color: 'black',
      minPrice: '100',
      maxPrice: '1000',
    }, 'gadgets', 'laptops');

    expect(query).toEqual({
      page: '2',
      shop_category: 'gadgets',
      search: 'Laptop',
      sort: 'price:asc',
      color: 'black',
      minPrice: '100',
      maxPrice: '1000',
      categories: 'laptops',
    });

    expect(
      productQuerySchema.safeParse(query).success,
    ).toBe(true);
  });

  it('does not bypass backend sorting validation', () => {
    const query = buildProductQuery({
      sort: '$where',
      order: 'asc',
    }, 'gadgets');

    expect(
      productQuerySchema.safeParse(query).success,
    ).toBe(false);
  });

  it('does not bypass backend price validation', () => {
    const query = buildProductQuery({
      minPrice: '1000',
      maxPrice: '100',
    }, 'gadgets');

    expect(
      productQuerySchema.safeParse(query).success,
    ).toBe(false);
  });

  it('does not bypass backend pagination validation', () => {
    const query = buildProductQuery({
      page: '-1',
    }, 'gadgets');

    expect(
      productQuerySchema.safeParse(query).success,
    ).toBe(false);
  });
});
