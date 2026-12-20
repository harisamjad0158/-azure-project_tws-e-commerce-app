import mongoose from 'mongoose';
import Order from '@/lib/models/order';
import Product from '@/lib/models/product';
import type { IOrder } from '@/lib/models/order';
import type { OrderStatus } from '@/lib/validation/commerce';
import { CheckoutError } from '@/lib/commerce/checkout-service';
import { apiError } from '@/lib/api/errors';

const transitions: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

export function canChangeOrderStatus(
  current: OrderStatus,
  next: OrderStatus,
): boolean {
  return current === next ||
    transitions[current]?.includes(next) === true;
}

export function handleOrderError(error: unknown) {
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

  if (error instanceof mongoose.Error.VersionError) {
    return apiError('Order changed. Refresh and retry.', 409);
  }

  if (error instanceof mongoose.Error.ValidationError) {
    return apiError('Invalid order data', 400);
  }

  return apiError('Internal Server Error', 500);
}

export async function populateOrder(
  order: mongoose.HydratedDocument<IOrder>,
) {
  const ids = order.items.map(item => item.product);

  const products = ids.length
    ? await Product.find({
        originalId: { $in: ids },
      })
    : [];

  return {
    ...order.toObject(),
    items: order.items.map(item => {
      const product = products.find(
        candidate => candidate.originalId === item.product,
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
  };
}

export async function changeOrderStatus(
  orderId: string,
  userId: string,
  role: 'user' | 'admin',
  next: OrderStatus,
) {
  if (role !== 'admin' && next !== 'cancelled') {
    throw new CheckoutError('Forbidden', 403);
  }

  return mongoose.connection.transaction(
    async session => {
      const filter = role === 'admin'
        ? { _id: orderId }
        : { _id: orderId, user: userId };

      const order = await Order.findOne(filter)
        .session(session);

      if (!order) {
        throw new CheckoutError('Order not found', 404);
      }

      if (order.status === next) {
        return order.toObject();
      }

      if (
        role !== 'admin' &&
        order.status !== 'pending'
      ) {
        throw new CheckoutError(
          'Cannot cancel order in current status',
          409,
        );
      }

      if (!canChangeOrderStatus(order.status, next)) {
        throw new CheckoutError(
          'Invalid order status transition',
          409,
        );
      }

      if (next === 'cancelled') {
        if (order.paymentStatus === 'paid') {
          throw new CheckoutError(
            'Paid orders require a refund workflow',
            409,
          );
        }

        if (order.inventoryDeducted) {
          const items = [...order.items].sort(
            (a, b) => a.product.localeCompare(b.product),
          );

          for (const item of items) {
            const result = await Product.updateOne(
              {
                originalId: item.product,
                amount: {
                  $gte: 0,
                  $lte: Number.MAX_SAFE_INTEGER - item.quantity,
                },
              },
              {
                $inc: { amount: item.quantity },
              },
              { session },
            );

            if (result.modifiedCount !== 1) {
              throw new CheckoutError(
                'Unable to restore order inventory',
                409,
              );
            }
          }

          order.inventoryDeducted = false;
        }
      }

      order.status = next;

      await order.save({ session });

      return order.toObject();
    },
  );
}
