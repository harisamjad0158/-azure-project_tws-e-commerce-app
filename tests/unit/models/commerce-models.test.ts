import {
  describe,
  expect,
  it,
} from 'vitest';

import Product from '@/lib/models/product';
import Cart from '@/lib/models/cart';
import Order from '@/lib/models/order';

const product = {
  originalId: 'product-001',
  title: 'Test Product',
  description: 'Test description',
  price: 19.99,
  amount: 10,
  shop_category: 'gadgets',
};

const item = {
  product: 'product-001',
  quantity: 2,
  price: 19.99,
};

const shippingAddress = {
  fullName: 'Test Customer',
  address: 'Test Street 10',
  city: 'Bremen',
  postalCode: '28195',
  country: 'Germany',
};

const order = {
  user: 'test-user',
  items: [item],
  total: 39.98,
  shippingAddress,
  paymentMethod: 'cash',
};

describe('Product database validation', () => {
  it('accepts a valid product', async () => {
    await expect(
      new Product(product).validate(),
    ).resolves.toBeUndefined();
  });

  it.each([
    { price: -1 },
    { price: Infinity },
    { price: NaN },
    { price: 1000001 },
    { oldPrice: -1 },
    { amount: -1 },
    { amount: 1.5 },
    { amount: Infinity },
    { rating: -1 },
    { rating: 5.1 },
    { sales: -1 },
    { sales: 1.5 },
    { title: '' },
    { originalId: '' },
    { shop_category: '' },
  ])('rejects invalid product %j', async patch => {
    const document = new Product({
      ...product,
      ...patch,
    });

    await expect(document.validate()).rejects.toThrow();
  });

  it('accepts zero price and zero inventory', async () => {
    const document = new Product({
      ...product,
      price: 0,
      amount: 0,
    });

    await expect(document.validate()).resolves.toBeUndefined();
  });

  it('provides default rating and sales', () => {
    const document = new Product(product);

    expect(document.rating).toBe(0);
    expect(document.sales).toBe(0);
  });
});

describe('Cart database validation', () => {
  it('accepts an empty cart', async () => {
    const cart = new Cart({
      user: 'test-user',
      items: [],
    });

    await cart.validate();

    expect(cart.total).toBe(0);
  });

  it('recalculates the authoritative cart total', async () => {
    const cart = new Cart({
      user: 'test-user',
      items: [item],
      total: 0.01,
    });

    await cart.validate();

    expect(cart.total).toBe(39.98);
  });

  it('calculates totals without common rounding errors', async () => {
    const cart = new Cart({
      user: 'test-user',
      items: [
        { product: 'p1', quantity: 1, price: 0.1 },
        { product: 'p2', quantity: 1, price: 0.2 },
      ],
    });

    await cart.validate();

    expect(cart.total).toBe(0.3);
  });

  it.each([
    { quantity: 0 },
    { quantity: -1 },
    { quantity: 1.5 },
    { quantity: 101 },
    { quantity: Infinity },
    { price: -1 },
    { price: Infinity },
    { price: NaN },
    { price: 1000001 },
    { product: '' },
  ])('rejects invalid cart item %j', async patch => {
    const cart = new Cart({
      user: 'test-user',
      items: [{ ...item, ...patch }],
    });

    await expect(cart.validate()).rejects.toThrow();
  });

  it('rejects a missing cart owner', async () => {
    const cart = new Cart({ items: [item] });

    await expect(cart.validate()).rejects.toThrow();
  });

  it('rejects duplicate cart products', async () => {
    const cart = new Cart({
      user: 'test-user',
      items: [item, item],
    });

    await expect(cart.validate()).rejects.toThrow();
  });

  it('rejects excessive cart size', async () => {
    const cart = new Cart({
      user: 'test-user',
      items: Array.from(
        { length: 101 },
        (_, index) => ({
          ...item,
          product: `p-${index}`,
        }),
      ),
    });

    await expect(cart.validate()).rejects.toThrow();
  });

  it('enables optimistic concurrency', () => {
    expect(
      Cart.schema.options.optimisticConcurrency,
    ).toBe(true);
  });
});

describe('Order database validation', () => {
  it('accepts a valid order', async () => {
    await expect(
      new Order(order).validate(),
    ).resolves.toBeUndefined();
  });

  it('defaults to pending order and payment status', () => {
    const document = new Order(order);

    expect(document.status).toBe('pending');
    expect(document.paymentStatus).toBe('pending');
  });

  it.each([
    { total: -1 },
    { total: Infinity },
    { total: NaN },
    { status: 'invalid' },
    { paymentStatus: 'invalid' },
    { paymentMethod: '' },
    { user: '' },
    { items: [] },
    { items: [item, item] },
    { shippingAddress: undefined },
    {
      shippingAddress: {
        ...shippingAddress,
        city: '',
      },
    },
  ])('rejects invalid order %j', async patch => {
    await expect(
      new Order({
        ...order,
        ...patch,
      }).validate(),
    ).rejects.toThrow();
  });

  it.each([
    { quantity: 0 },
    { quantity: -1 },
    { quantity: 1.5 },
    { quantity: 101 },
    { price: -1 },
    { price: Infinity },
    { price: NaN },
    { product: '' },
  ])('rejects invalid order item %j', async patch => {
    await expect(
      new Order({
        ...order,
        items: [{ ...item, ...patch }],
      }).validate(),
    ).rejects.toThrow();
  });

  it('enables optimistic concurrency', () => {
    expect(
      Order.schema.options.optimisticConcurrency,
    ).toBe(true);
  });
});
