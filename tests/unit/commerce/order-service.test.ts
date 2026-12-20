import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import mongoose from 'mongoose';

const mocks = vi.hoisted(() => ({
  findOrder: vi.fn(),
  session: vi.fn(),
  updateProduct: vi.fn(),
  findProducts: vi.fn(),
  save: vi.fn(),
}));

vi.mock('@/lib/models/order', () => ({
  default: {
    findOne: mocks.findOrder,
  },
}));

vi.mock('@/lib/models/product', () => ({
  default: {
    updateOne: mocks.updateProduct,
    find: mocks.findProducts,
  },
}));

import {
  canChangeOrderStatus,
  changeOrderStatus,
  handleOrderError,
} from '@/lib/commerce/order-service';

import {
  CheckoutError,
} from '@/lib/commerce/checkout-service';

import {
  calculateCheckoutTotal,
} from '@/lib/commerce/checkout-pricing';

import type {
  OrderStatus,
} from '@/lib/validation/commerce';

const ID = '507f1f77bcf86cd799439011';
const USER = 'customer-001';
const SESSION = { id: 'test-session' };

function makeOrder(
  status: OrderStatus = 'pending',
  inventoryDeducted = true,
  paymentStatus = 'pending',
) {
  return {
    _id: ID,
    user: USER,
    status,
    inventoryDeducted,
    paymentStatus,
    items: [
      {
        product: 'product-001',
        quantity: 2,
        price: 19.99,
      },
    ],
    save: mocks.save,
    toObject() {
      return {
        _id: this._id,
        status: this.status,
        inventoryDeducted: this.inventoryDeducted,
      };
    },
  };
}

beforeEach(() => {
  vi.resetAllMocks();

  vi.spyOn(
    mongoose.connection,
    'transaction',
  ).mockImplementation(async callback => {
    return callback(
      SESSION as unknown as mongoose.ClientSession,
    );
  });

  mocks.findOrder.mockReturnValue({
    session: mocks.session,
  });

  mocks.session.mockResolvedValue(makeOrder());

  mocks.updateProduct.mockResolvedValue({
    modifiedCount: 1,
  });

  mocks.save.mockResolvedValue(undefined);
});

describe('Order lifecycle transitions', () => {
  const states: OrderStatus[] = [
    'pending',
    'processing',
    'shipped',
    'delivered',
    'cancelled',
  ];

  const allowed: Record<OrderStatus, OrderStatus[]> = {
    pending: ['pending', 'processing', 'cancelled'],
    processing: ['processing', 'shipped', 'cancelled'],
    shipped: ['shipped', 'delivered'],
    delivered: ['delivered'],
    cancelled: ['cancelled'],
  };

  const cases = states.flatMap(current =>
    states.map(next => ({
      current,
      next,
      expected: allowed[current].includes(next),
    })),
  );

  it.each(cases)(
    '$current -> $next returns $expected',
    ({ current, next, expected }) => {
      expect(
        canChangeOrderStatus(current, next),
      ).toBe(expected);
    },
  );
});

describe('Transactional order cancellation', () => {
  it('restores deducted inventory and cancels the order', async () => {
    const order = makeOrder();

    mocks.session.mockResolvedValue(order);

    const result = await changeOrderStatus(
      ID, USER, 'user', 'cancelled',
    );

    expect(result.status).toBe('cancelled');
    expect(order.inventoryDeducted).toBe(false);

    expect(mocks.updateProduct)
      .toHaveBeenCalledWith(
        {
          originalId: 'product-001',
          amount: {
            $gte: 0,
            $lte: Number.MAX_SAFE_INTEGER - 2,
          },
        },
        { $inc: { amount: 2 } },
        { session: SESSION },
      );

    expect(mocks.save).toHaveBeenCalledWith({
      session: SESSION,
    });
  });

  it('restricts customer cancellation to their own order', async () => {
    await changeOrderStatus(
      ID, USER, 'user', 'cancelled',
    );

    expect(mocks.findOrder).toHaveBeenCalledWith({
      _id: ID,
      user: USER,
    });

    expect(mocks.session)
      .toHaveBeenCalledWith(SESSION);
  });

  it('does not restore inventory for a legacy order', async () => {
    mocks.session.mockResolvedValue(
      makeOrder('pending', false),
    );

    const result = await changeOrderStatus(
      ID, USER, 'user', 'cancelled',
    );

    expect(result.status).toBe('cancelled');

    expect(mocks.updateProduct)
      .not.toHaveBeenCalled();
  });

  it('does not restore inventory twice', async () => {
    const order = makeOrder();

    mocks.session.mockResolvedValue(order);

    await changeOrderStatus(
      ID, USER, 'user', 'cancelled',
    );

    await changeOrderStatus(
      ID, USER, 'user', 'cancelled',
    );

    expect(mocks.updateProduct)
      .toHaveBeenCalledTimes(1);

    expect(mocks.save)
      .toHaveBeenCalledTimes(1);
  });

  it('rejects paid order cancellation', async () => {
    mocks.session.mockResolvedValue(
      makeOrder('pending', true, 'paid'),
    );

    await expect(
      changeOrderStatus(
        ID, USER, 'user', 'cancelled',
      ),
    ).rejects.toMatchObject({ status: 409 });

    expect(mocks.updateProduct)
      .not.toHaveBeenCalled();
  });

  it.each([
    'processing',
    'shipped',
    'delivered',
  ] as const)(
    'rejects customer cancellation of %s orders',
    async status => {
      mocks.session.mockResolvedValue(
        makeOrder(status),
      );

      await expect(
        changeOrderStatus(
          ID, USER, 'user', 'cancelled',
        ),
      ).rejects.toMatchObject({ status: 409 });

      expect(mocks.updateProduct)
        .not.toHaveBeenCalled();
    },
  );

  it('allows administrators to cancel processing orders', async () => {
    mocks.session.mockResolvedValue(
      makeOrder('processing'),
    );

    const result = await changeOrderStatus(
      ID, 'admin-001', 'admin', 'cancelled',
    );

    expect(result.status).toBe('cancelled');

    expect(mocks.findOrder)
      .toHaveBeenCalledWith({ _id: ID });
  });

  it('rejects cancellation when inventory restoration fails', async () => {
    mocks.updateProduct.mockResolvedValue({
      modifiedCount: 0,
    });

    await expect(
      changeOrderStatus(
        ID, USER, 'user', 'cancelled',
      ),
    ).rejects.toMatchObject({ status: 409 });

    expect(mocks.save)
      .not.toHaveBeenCalled();
  });

  it('propagates database save failures', async () => {
    mocks.save.mockRejectedValue(
      new Error('Database save failed'),
    );

    await expect(
      changeOrderStatus(
        ID, USER, 'user', 'cancelled',
      ),
    ).rejects.toThrow('Database save failed');
  });

  it('returns 404 for an inaccessible order', async () => {
    mocks.session.mockResolvedValue(null);

    await expect(
      changeOrderStatus(
        ID, USER, 'user', 'cancelled',
      ),
    ).rejects.toMatchObject({ status: 404 });

    expect(mocks.updateProduct)
      .not.toHaveBeenCalled();
  });
});

describe('Order status authorization', () => {
  it.each([
    'pending',
    'processing',
    'shipped',
    'delivered',
  ] as const)(
    'rejects customer status update to %s',
    async status => {
      await expect(
        changeOrderStatus(
          ID, USER, 'user', status,
        ),
      ).rejects.toMatchObject({ status: 403 });

      expect(mocks.findOrder)
        .not.toHaveBeenCalled();
    },
  );

  it('allows an administrator to process an order', async () => {
    const result = await changeOrderStatus(
      ID, 'admin-001', 'admin', 'processing',
    );

    expect(result.status).toBe('processing');

    expect(mocks.updateProduct)
      .not.toHaveBeenCalled();
  });

  it('prevents skipping order lifecycle stages', async () => {
    await expect(
      changeOrderStatus(
        ID, 'admin-001', 'admin', 'delivered',
      ),
    ).rejects.toMatchObject({ status: 409 });

    expect(mocks.save)
      .not.toHaveBeenCalled();
  });

  it('prevents reopening a cancelled order', async () => {
    mocks.session.mockResolvedValue(
      makeOrder('cancelled', false),
    );

    await expect(
      changeOrderStatus(
        ID, 'admin-001', 'admin', 'pending',
      ),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe('Order error handling', () => {
  it.each([
    [new CheckoutError('Order not found', 404), 404],
    [new Error('Authentication required'), 401],
    [new SyntaxError('Malformed JSON'), 400],
    [new mongoose.Error.ValidationError(), 400],
    [new Error('Private database details'), 500],
    [null, 500],
  ])('maps error to HTTP %s / %s', (error, status) => {
    expect(
      handleOrderError(error).status,
    ).toBe(status);
  });

  it('maps optimistic concurrency errors to 409', () => {
    const error = Object.create(
      mongoose.Error.VersionError.prototype,
    );

    expect(handleOrderError(error).status).toBe(409);
  });

  it('does not expose internal database details', async () => {
    const response = handleOrderError(
      new Error('Private database details'),
    );

    expect(await response.json()).toEqual({
      error: 'Internal Server Error',
    });
  });
});

describe('Aggregate checkout pricing', () => {
  it('supports subtotals above the individual price limit', () => {
    expect(calculateCheckoutTotal([
      { price: 1000000, quantity: 2 },
    ])).toEqual({
      subtotal: 2000000,
      shipping: 10,
      tax: 10,
      total: 2000020,
    });
  });

  it('supports the maximum permitted checkout item count', () => {
    const items = Array.from(
      { length: 100 },
      () => ({
        price: 1000000,
        quantity: 100,
      }),
    );

    expect(
      calculateCheckoutTotal(items).total,
    ).toBe(10000000020);
  });
});
