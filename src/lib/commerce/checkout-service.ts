import mongoose from 'mongoose';
import type { z } from 'zod';

import Product from '@/lib/models/product';
import Order from '@/lib/models/order';
import Cart from '@/lib/models/cart';

import {
  checkoutSchema,
  moneySchema,
} from '@/lib/validation/commerce';

import {
  hasAvailableStock,
} from '@/lib/commerce/pricing';

import {
  calculateCheckoutTotal,
} from '@/lib/commerce/checkout-pricing';

type CheckoutInput = z.infer<typeof checkoutSchema>;

export class CheckoutError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'CheckoutError';
  }
}

function mapAddress(
  address: CheckoutInput['shippingAddress'],
) {
  return {
    fullName: address.title,
    address: address.streetAddress,
    city: address.city,
    postalCode: address.zip,
    country: address.country,
  };
}

export async function createCheckoutOrder(
  userId: string,
  input: CheckoutInput,
) {
  if (input.paymentMethod !== 'cash on delivery') {
    throw new CheckoutError(
      'Unsupported payment method',
      400,
    );
  }

  return mongoose.connection.transaction(
    async session => {
      const items: {
        product: string;
        quantity: number;
        price: number;
      }[] = [];

      // Stable ordering reduces conflicting stock updates.
      const requestedItems = [...input.items].sort(
        (a, b) => a.productId.localeCompare(b.productId),
      );

      for (const item of requestedItems) {
        const product = await Product.findOne({
          originalId: item.productId,
        }).session(session);

        if (!product) {
          throw new CheckoutError(
            'Product not found',
            404,
          );
        }

        if (!hasAvailableStock(
          item.quantity,
          product.amount,
        )) {
          throw new CheckoutError(
            'Insufficient inventory',
            409,
          );
        }

        const price = moneySchema.safeParse(
          product.price,
        );

        if (!price.success) {
          throw new CheckoutError(
            'Product unavailable',
            409,
          );
        }

        const updated = await Product.updateOne(
          {
            _id: product._id,
            amount: { $gte: item.quantity },
          },
          {
            $inc: {
              amount: -item.quantity,
            },
          },
          { session },
        );

        if (updated.modifiedCount !== 1) {
          throw new CheckoutError(
            'Inventory changed. Refresh and retry.',
            409,
          );
        }

        items.push({
          product: item.productId,
          quantity: item.quantity,
          price: price.data,
        });
      }

      const totals = calculateCheckoutTotal(items);

      const order = new Order({
        user: userId,
        items,
        ...totals,
        shippingAddress: mapAddress(
          input.shippingAddress,
        ),
        billingAddress: mapAddress(
          input.billingAddress,
        ),
        paymentMethod: input.paymentMethod,
        paymentStatus: 'pending',
        status: 'pending',
        inventoryDeducted: true,
      });

      await order.save({ session });

      await Cart.deleteOne(
        { user: userId },
        { session },
      );

      return order.toObject();
    },
  );
}
