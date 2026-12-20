import {
  idempotencyKeySchema,
} from '@/lib/commerce/idempotency';

import {
  ensureCheckoutIndex,
} from '@/lib/commerce/order-index';

import {
  NextRequest,
  NextResponse,
} from 'next/server';

import dbConnect from '@/lib/db';
import Order from '@/lib/models/order';
import Product from '@/lib/models/product';

import { requireAuth } from '@/lib/auth/utils';
import { apiError } from '@/lib/api/errors';

import {
  checkoutSchema,
  orderPaginationSchema,
} from '@/lib/validation/commerce';

import {
  CheckoutError,
  createIdempotentCheckout,
} from '@/lib/commerce/checkout-service';

function handleOrderError(error: unknown) {
  if (error instanceof CheckoutError) {
    return apiError(error.message, error.status);
  }

  if (
    error instanceof Error &&
    error.message === 'Authentication required'
  ) {
    return apiError('Authentication required', 401);
  }

  if (error instanceof SyntaxError) {
    return apiError('Invalid JSON payload', 400);
  }

  return apiError('Internal Server Error', 500);
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuth(request);

    const parsed = orderPaginationSchema.safeParse(
      Object.fromEntries(
        new URL(request.url).searchParams.entries(),
      ),
    );

    if (!parsed.success) {
      return apiError('Invalid pagination', 400);
    }

    const { page, limit } = parsed.data;

    await dbConnect();

    const orders = await Order.find({
      user: auth.userId,
    })
      .sort({ createdAt: -1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit);

    const ids = [...new Set(
      orders.flatMap(order =>
        order.items.map(item => item.product),
      ),
    )];

    const products = ids.length
      ? await Product.find({
          originalId: { $in: ids },
        })
      : [];

    const populatedOrders = orders.map(order => ({
      ...order.toObject(),
      items: order.items.map(item => {
        const product = products.find(
          product => product.originalId === item.product,
        );

        return {
          quantity: item.quantity,
          price: item.price,
          product: product
            ? {
                _id: product._id,
                originalId: product.originalId,
                title: product.title,
                price: product.price,
                image: product.image,
              }
            : null,
        };
      }),
    }));

    return NextResponse.json({
      orders: populatedOrders,
      page,
      limit,
    });
  } catch (error: unknown) {
    return handleOrderError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request);

    const parsed = checkoutSchema.safeParse(
      await request.json(),
    );

    if (!parsed.success) {
      return apiError('Invalid checkout payload', 400);
    }

    if (
      parsed.data.paymentMethod !== 'cash on delivery'
    ) {
      return apiError('Unsupported payment method', 400);
    }

    const key = idempotencyKeySchema.safeParse(
      request.headers.get('Idempotency-Key'),
    );

    if (!key.success) {
      return apiError(
        'Valid Idempotency-Key header required',
        400,
      );
    }

    await dbConnect();

    try {
      await ensureCheckoutIndex();
    } catch {
      return apiError(
        'Checkout temporarily unavailable',
        503,
      );
    }

    const result = await createIdempotentCheckout(
      auth.userId,
      parsed.data,
      key.data.toLowerCase(),
    );

    return NextResponse.json({
      message: 'Order created successfully',
      order: result.order,
      replayed: result.replayed,
    }, {
      status: result.replayed ? 200 : 201,
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (error: unknown) {
    return handleOrderError(error);
  }
}
