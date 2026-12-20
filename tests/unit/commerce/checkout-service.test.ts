import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  productFindOne: vi.fn(),
  productSession: vi.fn(),
  productUpdate: vi.fn(),
  orderConstructor: vi.fn(),
  orderSave: vi.fn(),
  cartDelete: vi.fn(),
}));

vi.mock('mongoose', () => ({
  default: {
    connection: {
      transaction: mocks.transaction,
    },
  },
}));

vi.mock('@/lib/models/product', () => ({
  default: {
    findOne: mocks.productFindOne,
    updateOne: mocks.productUpdate,
  },
}));

vi.mock('@/lib/models/cart', () => ({
  default: {
    deleteOne: mocks.cartDelete,
  },
}));

vi.mock('@/lib/models/order', () => ({
  default: class MockOrder {
    constructor(data: unknown) {
      mocks.orderConstructor(data);
    }

    save = mocks.orderSave;

    toObject() {
      return {
        _id: 'created-order',
      };
    }
  },
}));

import {
  CheckoutError,
  createCheckoutOrder,
} from '@/lib/commerce/checkout-service';

import {
  checkoutSchema,
} from '@/lib/validation/commerce';

import type { z } from 'zod';

type CheckoutInput = z.infer<typeof checkoutSchema>;

const USER = 'customer-001';

const SESSION = {
  id: 'mock-transaction-session',
};

const PRODUCT = {
  _id: 'database-product-001',
  originalId: 'product-001',
  price: 19.99,
  amount: 10,
};

const ADDRESS = {
  title: 'Test Customer',
  streetAddress: 'Test Street 10',
  city: 'Bremen',
  zip: '28195',
  country: 'Germany',
};

function input(
  overrides: Partial<CheckoutInput> = {},
): CheckoutInput {
  return {
    shippingAddress: { ...ADDRESS },
    billingAddress: { ...ADDRESS },
    paymentMethod: 'cash on delivery',
    items: [
      {
        productId: PRODUCT.originalId,
        quantity: 2,
        price: 0.01,
      },
    ],
    total: 0.02,
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetAllMocks();

  mocks.transaction.mockImplementation(
    async (
      callback: (
        session: typeof SESSION,
      ) => Promise<unknown>,
    ) => callback(SESSION),
  );

  mocks.productFindOne.mockReturnValue({
    session: mocks.productSession,
  });

  mocks.productSession.mockResolvedValue({
    ...PRODUCT,
  });

  mocks.productUpdate.mockResolvedValue({
    acknowledged: true,
    matchedCount: 1,
    modifiedCount: 1,
  });

  mocks.orderSave.mockResolvedValue(undefined);

  mocks.cartDelete.mockResolvedValue({
    acknowledged: true,
    deletedCount: 1,
  });
});

describe('Transactional checkout success', () => {
  it('creates an order inside a transaction', async () => {
    const result = await createCheckoutOrder(
      USER,
      input(),
    );

    expect(mocks.transaction)
      .toHaveBeenCalledTimes(1);

    expect(result).toEqual({
      _id: 'created-order',
    });
  });

  it('uses the authenticated customer identity', async () => {
    await createCheckoutOrder(USER, input());

    expect(mocks.orderConstructor)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          user: USER,
        }),
      );
  });

  it('ignores manipulated client prices and totals', async () => {
    await createCheckoutOrder(USER, input());

    expect(mocks.orderConstructor)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          items: [{
            product: PRODUCT.originalId,
            quantity: 2,
            price: 19.99,
          }],
          subtotal: 39.98,
          shipping: 10,
          tax: 10,
          total: 59.98,
        }),
      );
  });

  it('retrieves products using originalId', async () => {
    await createCheckoutOrder(USER, input());

    expect(mocks.productFindOne)
      .toHaveBeenCalledWith({
        originalId: PRODUCT.originalId,
      });
  });

  it('uses a conditional atomic stock deduction', async () => {
    await createCheckoutOrder(USER, input());

    expect(mocks.productUpdate)
      .toHaveBeenCalledWith(
        {
          _id: PRODUCT._id,
          amount: { $gte: 2 },
        },
        {
          $inc: { amount: -2 },
        },
        { session: SESSION },
      );
  });

  it('propagates the transaction session', async () => {
    await createCheckoutOrder(USER, input());

    expect(mocks.productSession)
      .toHaveBeenCalledWith(SESSION);

    expect(mocks.orderSave)
      .toHaveBeenCalledWith({
        session: SESSION,
      });

    expect(mocks.cartDelete)
      .toHaveBeenCalledWith(
        { user: USER },
        { session: SESSION },
      );
  });

  it('stores the shipping and billing addresses', async () => {
    await createCheckoutOrder(
      USER,
      input({
        billingAddress: {
          ...ADDRESS,
          city: 'Hamburg',
        },
      }),
    );

    expect(mocks.orderConstructor)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          shippingAddress: {
            fullName: ADDRESS.title,
            address: ADDRESS.streetAddress,
            city: 'Bremen',
            postalCode: ADDRESS.zip,
            country: ADDRESS.country,
          },
          billingAddress: {
            fullName: ADDRESS.title,
            address: ADDRESS.streetAddress,
            city: 'Hamburg',
            postalCode: ADDRESS.zip,
            country: ADDRESS.country,
          },
        }),
      );
  });

  it('sets safe initial order and payment states', async () => {
    await createCheckoutOrder(USER, input());

    expect(mocks.orderConstructor)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'pending',
          paymentStatus: 'pending',
          paymentMethod: 'cash on delivery',
          inventoryDeducted: true,
        }),
      );
  });

  it('saves the order before deleting the cart', async () => {
    await createCheckoutOrder(USER, input());

    expect(
      mocks.orderSave.mock.invocationCallOrder[0],
    ).toBeLessThan(
      mocks.cartDelete.mock.invocationCallOrder[0],
    );
  });

  it('accepts the exact available inventory', async () => {
    await createCheckoutOrder(
      USER,
      input({
        items: [{
          productId: PRODUCT.originalId,
          quantity: 10,
        }],
      }),
    );

    expect(mocks.orderSave)
      .toHaveBeenCalledTimes(1);
  });

  it('processes multiple products in stable order', async () => {
    mocks.productSession
      .mockResolvedValueOnce({
        ...PRODUCT,
        originalId: 'a-product',
        _id: 'db-a',
        price: 10,
      })
      .mockResolvedValueOnce({
        ...PRODUCT,
        originalId: 'z-product',
        _id: 'db-z',
        price: 20,
      });

    await createCheckoutOrder(
      USER,
      input({
        items: [
          { productId: 'z-product', quantity: 1 },
          { productId: 'a-product', quantity: 2 },
        ],
      }),
    );

    expect(mocks.productFindOne)
      .toHaveBeenNthCalledWith(
        1,
        { originalId: 'a-product' },
      );

    expect(mocks.productFindOne)
      .toHaveBeenNthCalledWith(
        2,
        { originalId: 'z-product' },
      );

    expect(mocks.orderConstructor)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          subtotal: 40,
          total: 60,
        }),
      );
  });
});

describe('Transactional checkout failures', () => {
  it.each([
    'credit card',
    'paypal',
    'bank transfer',
    'invalid',
    '',
  ])('rejects unsupported payment method %s', async method => {
    await expect(
      createCheckoutOrder(
        USER,
        input({ paymentMethod: method }),
      ),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Unsupported payment method',
    });

    expect(mocks.transaction)
      .not.toHaveBeenCalled();
  });

  it('rejects a missing product', async () => {
    mocks.productSession.mockResolvedValue(null);

    await expect(
      createCheckoutOrder(USER, input()),
    ).rejects.toMatchObject({
      status: 404,
    });

    expect(mocks.productUpdate)
      .not.toHaveBeenCalled();

    expect(mocks.orderSave)
      .not.toHaveBeenCalled();

    expect(mocks.cartDelete)
      .not.toHaveBeenCalled();
  });

  it.each([0, 1])(
    'rejects insufficient stock: %s',
    async amount => {
      mocks.productSession.mockResolvedValue({
        ...PRODUCT,
        amount,
      });

      await expect(
        createCheckoutOrder(USER, input()),
      ).rejects.toMatchObject({
        status: 409,
        message: 'Insufficient inventory',
      });

      expect(mocks.productUpdate)
        .not.toHaveBeenCalled();

      expect(mocks.orderSave)
        .not.toHaveBeenCalled();
    },
  );

  it.each([
    -1,
    Infinity,
    NaN,
    1000001,
  ])('rejects invalid database price %s', async price => {
    mocks.productSession.mockResolvedValue({
      ...PRODUCT,
      price,
    });

    await expect(
      createCheckoutOrder(USER, input()),
    ).rejects.toMatchObject({
      status: 409,
      message: 'Product unavailable',
    });

    expect(mocks.productUpdate)
      .not.toHaveBeenCalled();

    expect(mocks.orderSave)
      .not.toHaveBeenCalled();
  });

  it('rejects a concurrent inventory change', async () => {
    mocks.productUpdate.mockResolvedValue({
      matchedCount: 0,
      modifiedCount: 0,
    });

    await expect(
      createCheckoutOrder(USER, input()),
    ).rejects.toMatchObject({
      status: 409,
      message: 'Inventory changed. Refresh and retry.',
    });

    expect(mocks.orderSave)
      .not.toHaveBeenCalled();

    expect(mocks.cartDelete)
      .not.toHaveBeenCalled();
  });

  it('propagates a product lookup failure', async () => {
    mocks.productSession.mockRejectedValue(
      new Error('Database lookup failed'),
    );

    await expect(
      createCheckoutOrder(USER, input()),
    ).rejects.toThrow('Database lookup failed');

    expect(mocks.orderSave)
      .not.toHaveBeenCalled();
  });

  it('propagates a stock update failure', async () => {
    mocks.productUpdate.mockRejectedValue(
      new Error('Stock update failed'),
    );

    await expect(
      createCheckoutOrder(USER, input()),
    ).rejects.toThrow('Stock update failed');

    expect(mocks.orderSave)
      .not.toHaveBeenCalled();
  });

  it('does not delete the cart when order creation fails', async () => {
    mocks.orderSave.mockRejectedValue(
      new Error('Order save failed'),
    );

    await expect(
      createCheckoutOrder(USER, input()),
    ).rejects.toThrow('Order save failed');

    expect(mocks.cartDelete)
      .not.toHaveBeenCalled();
  });

  it('propagates cart deletion failure to the transaction', async () => {
    mocks.cartDelete.mockRejectedValue(
      new Error('Cart deletion failed'),
    );

    await expect(
      createCheckoutOrder(USER, input()),
    ).rejects.toThrow('Cart deletion failed');
  });

  it('does not create an order after a later product fails', async () => {
    mocks.productSession
      .mockResolvedValueOnce(PRODUCT)
      .mockResolvedValueOnce(null);

    await expect(
      createCheckoutOrder(
        USER,
        input({
          items: [
            { productId: 'a-product', quantity: 1 },
            { productId: 'b-product', quantity: 1 },
          ],
        }),
      ),
    ).rejects.toMatchObject({
      status: 404,
    });

    expect(mocks.productUpdate)
      .toHaveBeenCalledTimes(1);

    expect(mocks.orderSave)
      .not.toHaveBeenCalled();

    expect(mocks.cartDelete)
      .not.toHaveBeenCalled();
  });

  it('propagates transaction infrastructure failures', async () => {
    mocks.transaction.mockRejectedValue(
      new Error('Transaction unavailable'),
    );

    await expect(
      createCheckoutOrder(USER, input()),
    ).rejects.toThrow('Transaction unavailable');

    expect(mocks.productFindOne)
      .not.toHaveBeenCalled();
  });
});

describe('Checkout domain errors', () => {
  it('preserves the error status and message', () => {
    const error = new CheckoutError(
      'Insufficient inventory',
      409,
    );

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('CheckoutError');
    expect(error.status).toBe(409);
    expect(error.message)
      .toBe('Insufficient inventory');
  });
});
