import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  calculateCheckoutTotal,
  SHIPPING_FEE,
  DEMO_TAX_FEE,
} from '@/lib/commerce/checkout-pricing';

describe('Server checkout pricing', () => {
  it('uses the configured demo shipping fee', () => {
    expect(SHIPPING_FEE).toBe(10);
  });

  it('uses the configured demo tax fee', () => {
    expect(DEMO_TAX_FEE).toBe(10);
  });

  it('calculates a complete order total', () => {
    expect(calculateCheckoutTotal([
      { price: 799.99, quantity: 2 },
    ])).toEqual({
      subtotal: 1599.98,
      shipping: 10,
      tax: 10,
      total: 1619.98,
    });
  });

  it('calculates multiple products', () => {
    expect(calculateCheckoutTotal([
      { price: 19.99, quantity: 2 },
      { price: 5.50, quantity: 3 },
    ])).toEqual({
      subtotal: 56.48,
      shipping: 10,
      tax: 10,
      total: 76.48,
    });
  });

  it('avoids common floating-point errors', () => {
    expect(calculateCheckoutTotal([
      { price: 0.1, quantity: 1 },
      { price: 0.2, quantity: 1 },
    ]).total).toBe(20.3);
  });

  it('supports free products', () => {
    expect(calculateCheckoutTotal([
      { price: 0, quantity: 2 },
    ]).total).toBe(20);
  });

  it.each([
    { price: -1, quantity: 1 },
    { price: Infinity, quantity: 1 },
    { price: NaN, quantity: 1 },
    { price: 10, quantity: 0 },
    { price: 10, quantity: -1 },
    { price: 10, quantity: 1.5 },
    { price: 10, quantity: 101 },
  ])('rejects invalid priced item %j', item => {
    expect(
      () => calculateCheckoutTotal([item]),
    ).toThrow();
  });
});
