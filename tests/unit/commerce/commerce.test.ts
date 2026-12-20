import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  cartItemSchema,
  cartQuantitySchema,
  checkoutSchema,
  moneySchema,
  orderIdSchema,
  orderPaginationSchema,
  orderStatusUpdateSchema,
  quantitySchema,
} from '@/lib/validation/commerce';

import {
  calculateTotal,
  hasAvailableStock,
  toMinorUnits,
} from '@/lib/commerce/pricing';

import {
  canTransitionOrder,
} from '@/lib/commerce/order-status';

const address = {
  title: 'Test Customer',
  streetAddress: 'Test Street 10',
  city: 'Bremen',
  zip: '28195',
  country: 'Germany',
};

const checkout = {
  shippingAddress: address,
  billingAddress: address,
  paymentMethod: 'cash',
  items: [
    {
      productId: 'product-001',
      quantity: 2,
      price: 19.99,
    },
  ],
  total: 39.98,
};

describe('Quantity validation', () => {
  it.each([1, 2, 50, 100])(
    'accepts quantity %s',
    quantity => {
      expect(quantitySchema.safeParse(quantity).success)
        .toBe(true);
    },
  );

  it.each([
    { value: 0 },
    { value: -1 },
    { value: 101 },
    { value: 1.5 },
    { value: NaN },
    { value: Infinity },
    { value: '2' },
    { value: null },
    { value: undefined },
    { value: true },
    { value: {} },
    { value: [] },
  ])('rejects invalid quantity $value', ({ value }) => {
    expect(quantitySchema.safeParse(value).success)
      .toBe(false);
  });
});

describe('Cart request validation', () => {
  it('accepts a valid cart item', () => {
    expect(cartItemSchema.safeParse({
      productId: 'product-001',
      quantity: 2,
    }).success).toBe(true);
  });

  it('accepts legacy client price fields', () => {
    expect(cartItemSchema.safeParse({
      productId: 'product-001',
      quantity: 2,
      price: 0.01,
    }).success).toBe(true);
  });

  it.each([
    { productId: '' },
    { productId: ' ' },
    { productId: 'x'.repeat(201) },
    { productId: { $ne: null } },
    { quantity: -1 },
    { quantity: 1.5 },
    { price: -1 },
    { price: Infinity },
    { user: 'another-user' },
    { role: 'admin' },
    { $set: { quantity: 100 } },
    { $inc: { quantity: 100 } },
  ])('rejects invalid cart payload %j', patch => {
    expect(cartItemSchema.safeParse({
      productId: 'product-001',
      quantity: 2,
      ...patch,
    }).success).toBe(false);
  });

  it('accepts valid quantity updates', () => {
    expect(cartQuantitySchema.safeParse({
      quantity: 5,
    }).success).toBe(true);
  });

  it.each([
    {},
    { quantity: 0 },
    { quantity: -1 },
    { quantity: 1.5 },
    { quantity: 101 },
    { quantity: '5' },
    { quantity: 2, price: 0.01 },
    { quantity: 2, user: 'another-user' },
    { $set: { quantity: 10 } },
  ])('rejects invalid quantity update %j', payload => {
    expect(cartQuantitySchema.safeParse(payload).success)
      .toBe(false);
  });
});

describe('Checkout validation', () => {
  it('accepts valid checkout data', () => {
    expect(checkoutSchema.safeParse(checkout).success)
      .toBe(true);
  });

  it('accepts checkout without client prices', () => {
    expect(checkoutSchema.safeParse({
      ...checkout,
      total: undefined,
      items: [
        { productId: 'product-001', quantity: 2 },
      ],
    }).success).toBe(true);
  });

  it.each([
    { items: [] },
    { items: null },
    { items: [{ productId: 'p1', quantity: 0 }] },
    { items: [{ productId: 'p1', quantity: -1 }] },
    { items: [{ productId: 'p1', quantity: 1.5 }] },
    { shippingAddress: undefined },
    { billingAddress: undefined },
    { shippingAddress: { ...address, city: '' } },
    { shippingAddress: { ...address, zip: '' } },
    { shippingAddress: { ...address, country: '' } },
    { paymentMethod: '' },
    { paymentMethod: 'x'.repeat(51) },
    { total: -1 },
    { total: Infinity },
    { user: 'another-user' },
    { status: 'delivered' },
    { paymentStatus: 'paid' },
    { $set: { total: 0 } },
  ])('rejects invalid checkout payload %j', patch => {
    expect(checkoutSchema.safeParse({
      ...checkout,
      ...patch,
    }).success).toBe(false);
  });

  it('rejects duplicate product identifiers', () => {
    expect(checkoutSchema.safeParse({
      ...checkout,
      items: [
        { productId: 'p1', quantity: 1 },
        { productId: 'p1', quantity: 2 },
      ],
    }).success).toBe(false);
  });

  it('rejects more than 100 items', () => {
    expect(checkoutSchema.safeParse({
      ...checkout,
      items: Array.from(
        { length: 101 },
        (_, index) => ({
          productId: `p-${index}`,
          quantity: 1,
        }),
      ),
    }).success).toBe(false);
  });
});

describe('Money validation', () => {
  it.each([0, 0.01, 19.99, 1000000])(
    'accepts monetary value %s',
    price => {
      expect(moneySchema.safeParse(price).success)
        .toBe(true);
    },
  );

  it.each([
    { value: -1 },
    { value: Infinity },
    { value: NaN },
    { value: 1000001 },
    { value: '19.99' },
    { value: null },
  ])('rejects invalid monetary value $value', ({ value }) => {
    expect(moneySchema.safeParse(value).success)
      .toBe(false);
  });
});

describe('Server-side pricing', () => {
  it.each([
    [0, 0],
    [0.01, 1],
    [19.99, 1999],
    [1.005, 101],
    [100, 10000],
  ])('converts %s to %s minor units', (price, expected) => {
    expect(toMinorUnits(price)).toBe(expected);
  });

  it('returns zero for an empty cart', () => {
    expect(calculateTotal([])).toBe(0);
  });

  it('calculates quantity multiplied by price', () => {
    expect(calculateTotal([
      { price: 19.99, quantity: 2 },
    ])).toBe(39.98);
  });

  it('calculates multiple products', () => {
    expect(calculateTotal([
      { price: 19.99, quantity: 2 },
      { price: 5.50, quantity: 3 },
    ])).toBe(56.48);
  });

  it('avoids common floating-point errors', () => {
    expect(calculateTotal([
      { price: 0.1, quantity: 1 },
      { price: 0.2, quantity: 1 },
    ])).toBe(0.3);
  });

  it('supports free products', () => {
    expect(calculateTotal([
      { price: 0, quantity: 5 },
    ])).toBe(0);
  });

  it.each([
    { price: -1, quantity: 1 },
    { price: NaN, quantity: 1 },
    { price: Infinity, quantity: 1 },
    { price: 10, quantity: 0 },
    { price: 10, quantity: -1 },
    { price: 10, quantity: 1.5 },
    { price: 10, quantity: 101 },
  ])('rejects invalid priced item %j', item => {
    expect(() => calculateTotal([item])).toThrow();
  });
});

describe('Inventory availability', () => {
  it.each([
    [1, 10, true],
    [10, 10, true],
    [11, 10, false],
    [1, 0, false],
    [1, -1, false],
    [0, 10, false],
    [-1, 10, false],
    [1.5, 10, false],
    [101, 1000, false],
    [1, NaN, false],
    [1, Infinity, false],
    [1, 2.5, false],
  ])(
    'quantity %s with stock %s returns %s',
    (quantity, stock, expected) => {
      expect(hasAvailableStock(quantity, stock))
        .toBe(expected);
    },
  );
});

describe('Order identifier validation', () => {
  it('accepts a valid ObjectId', () => {
    expect(orderIdSchema.safeParse(
      '507f1f77bcf86cd799439011',
    ).success).toBe(true);
  });

  it.each([
    '',
    'invalid',
    '507f1f77bcf86cd79943901',
    'z'.repeat(24),
    'x'.repeat(100),
  ])('rejects invalid order ID %s', id => {
    expect(orderIdSchema.safeParse(id).success)
      .toBe(false);
  });
});

describe('Order pagination', () => {
  it('uses safe defaults', () => {
    expect(orderPaginationSchema.parse({}))
      .toEqual({ page: 1, limit: 5 });
  });

  it('converts valid query parameters', () => {
    expect(orderPaginationSchema.parse({
      page: '2',
      limit: '10',
    })).toEqual({ page: 2, limit: 10 });
  });

  it.each([
    { page: '0' },
    { page: '-1' },
    { page: '1.5' },
    { page: '10001' },
    { page: 'abc' },
    { limit: '0' },
    { limit: '-1' },
    { limit: '101' },
    { limit: '1.5' },
    { limit: 'Infinity' },
  ])('rejects invalid pagination %j', input => {
    expect(orderPaginationSchema.safeParse(input).success)
      .toBe(false);
  });
});

describe('Order status validation', () => {
  it.each([
    'pending',
    'processing',
    'shipped',
    'delivered',
    'cancelled',
  ])('accepts status %s', status => {
    expect(orderStatusUpdateSchema.safeParse({
      status,
    }).success).toBe(true);
  });

  it.each([
    {},
    { status: 'unknown' },
    { status: '' },
    { status: null },
    { status: { $ne: null } },
    { status: 'shipped', paymentStatus: 'paid' },
    { status: 'shipped', user: 'another-user' },
    { $set: { status: 'delivered' } },
  ])('rejects invalid status update %j', input => {
    expect(orderStatusUpdateSchema.safeParse(input).success)
      .toBe(false);
  });
});

describe('Order lifecycle transitions', () => {
  const statuses = [
    'pending',
    'processing',
    'shipped',
    'delivered',
    'cancelled',
  ] as const;

  const allowed = new Set([
    'pending:processing',
    'pending:cancelled',
    'processing:shipped',
    'processing:cancelled',
    'shipped:delivered',
  ]);

  const cases = statuses.flatMap(current =>
    statuses.map(next => ({
      current,
      next,
      expected: allowed.has(`${current}:${next}`),
    })),
  );

  it.each(cases)(
    '$current to $next returns $expected',
    ({ current, next, expected }) => {
      expect(canTransitionOrder(current, next))
        .toBe(expected);
    },
  );
});
