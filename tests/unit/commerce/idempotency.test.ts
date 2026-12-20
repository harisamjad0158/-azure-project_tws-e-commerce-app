import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';

import {
  checkoutFingerprint,
  idempotencyKeySchema,
} from '@/lib/commerce/idempotency';

import {
  checkoutSchema,
} from '@/lib/validation/commerce';

const address = {
  title: 'Test Customer',
  streetAddress: 'Test Street 1',
  city: 'Bremen',
  zip: '28195',
  country: 'Germany',
};

const input = checkoutSchema.parse({
  shippingAddress: address,
  billingAddress: address,
  paymentMethod: 'cash on delivery',
  items: [
    { productId: 'product-a', quantity: 2, price: 10 },
    { productId: 'product-b', quantity: 1, price: 20 },
  ],
  total: 40,
});

describe('Idempotency key validation', () => {
  it('accepts a generated UUID', () => {
    expect(
      idempotencyKeySchema.safeParse(randomUUID()).success,
    ).toBe(true);
  });

  it.each([
    '',
    'invalid-key',
    null,
    undefined,
    123,
    {},
    'a'.repeat(1000),
    '00000000-invalid-0000-000000000000',
  ])('rejects invalid key %j', key => {
    expect(
      idempotencyKeySchema.safeParse(key).success,
    ).toBe(false);
  });
});

describe('Checkout request fingerprint', () => {
  it('produces a SHA-256 hexadecimal fingerprint', () => {
    expect(checkoutFingerprint(input))
      .toMatch(/^[a-f0-9]{64}$/);
  });

  it('is deterministic', () => {
    expect(checkoutFingerprint(input))
      .toBe(checkoutFingerprint(structuredClone(input)));
  });

  it('ignores item ordering', () => {
    expect(checkoutFingerprint({
      ...input,
      items: [...input.items].reverse(),
    })).toBe(checkoutFingerprint(input));
  });

  it('ignores untrusted client totals', () => {
    expect(checkoutFingerprint({
      ...input,
      total: 999,
    })).toBe(checkoutFingerprint(input));
  });

  it('ignores untrusted client prices', () => {
    expect(checkoutFingerprint({
      ...input,
      items: input.items.map(item => ({
        ...item,
        price: 1,
      })),
    })).toBe(checkoutFingerprint(input));
  });

  it('detects changed quantities', () => {
    expect(checkoutFingerprint({
      ...input,
      items: input.items.map(item => ({
        ...item,
        quantity: 5,
      })),
    })).not.toBe(checkoutFingerprint(input));
  });

  it('detects changed product identifiers', () => {
    expect(checkoutFingerprint({
      ...input,
      items: [
        { productId: 'different-product', quantity: 2 },
      ],
    })).not.toBe(checkoutFingerprint(input));
  });

  it('detects changed shipping addresses', () => {
    expect(checkoutFingerprint({
      ...input,
      shippingAddress: {
        ...input.shippingAddress,
        city: 'Hamburg',
      },
    })).not.toBe(checkoutFingerprint(input));
  });

  it('detects changed billing addresses', () => {
    expect(checkoutFingerprint({
      ...input,
      billingAddress: {
        ...input.billingAddress,
        zip: '20095',
      },
    })).not.toBe(checkoutFingerprint(input));
  });

  it('detects changed payment methods', () => {
    expect(checkoutFingerprint({
      ...input,
      paymentMethod: 'other-method',
    })).not.toBe(checkoutFingerprint(input));
  });

  it('does not mutate the original request', () => {
    const copy = structuredClone(input);

    checkoutFingerprint(input);

    expect(input).toEqual(copy);
  });
});
