import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  getCheckoutKey,
  clearCheckoutKey,
} from '@/lib/commerce/browser-checkout';

const payload = {
  items: [{ productId: 'product-a', quantity: 2 }],
};

beforeEach(() => {
  const storage = new Map<string, string>();

  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) =>
      storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
});

describe('Browser checkout request protection', () => {
  it('generates a valid request key', async () => {
    const key = await getCheckoutKey(payload);

    expect(key).toMatch(
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i,
    );
  });

  it('reuses the key for an identical retry', async () => {
    const first = await getCheckoutKey(payload);
    const second = await getCheckoutKey(payload);

    expect(second).toBe(first);
  });

  it('generates a new key when the request changes', async () => {
    const first = await getCheckoutKey(payload);

    const second = await getCheckoutKey({
      items: [{ productId: 'product-a', quantity: 3 }],
    });

    expect(second).not.toBe(first);
  });

  it('clears the key after successful checkout', async () => {
    const first = await getCheckoutKey(payload);

    clearCheckoutKey();

    expect(await getCheckoutKey(payload)).not.toBe(first);
  });

  it('recovers from invalid stored JSON', async () => {
    sessionStorage.setItem(
      'easyshop.checkout.request',
      '{invalid',
    );

    expect(await getCheckoutKey(payload))
      .toHaveLength(36);
  });

  it('does not store the original customer payload', async () => {
    await getCheckoutKey({
      name: 'Test Customer',
      address: 'Example Street',
    });

    const stored = sessionStorage.getItem(
      'easyshop.checkout.request',
    );

    expect(stored).not.toContain('Test Customer');
    expect(stored).not.toContain('Example Street');
  });
});
