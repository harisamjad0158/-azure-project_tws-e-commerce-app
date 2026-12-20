import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/db';
import Cart from '@/lib/models/cart';
import Product from '@/lib/models/product';
import { requireAuth } from '@/lib/auth/utils';
import { apiError } from '@/lib/api/errors';
import {
  cartItemSchema,
  moneySchema,
} from '@/lib/validation/commerce';
import {
  calculateTotal,
  hasAvailableStock,
} from '@/lib/commerce/pricing';
import {
  handleCartError,
  populatedCartResponse,
} from '@/lib/commerce/cart-service';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuth(request);

    await dbConnect();

    const cart = await Cart.findOne({
      user: auth.userId,
    });

    if (!cart) {
      return NextResponse.json({
        items: [],
        total: 0,
      });
    }

    return await populatedCartResponse(cart);
  } catch (error: unknown) {
    return handleCartError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request);

    const parsed = cartItemSchema.safeParse(
      await request.json(),
    );

    if (!parsed.success) {
      return apiError('Invalid cart payload', 400);
    }

    const { productId, quantity } = parsed.data;

    await dbConnect();

    const product = await Product.findOne({
      originalId: productId,
    });

    if (!product) {
      return apiError('Product not found', 404);
    }

    if (!hasAvailableStock(quantity, product.amount)) {
      return apiError('Insufficient inventory', 409);
    }

    const price = moneySchema.safeParse(product.price);

    if (!price.success) {
      return apiError('Product unavailable', 409);
    }

    let cart = await Cart.findOne({
      user: auth.userId,
    });

    if (!cart) {
      cart = new Cart({
        user: auth.userId,
        items: [],
        total: 0,
      });
    }

    const existing = cart.items.find(
      item => item.product === productId,
    );

    if (existing) {
      existing.quantity = quantity;
      existing.price = price.data;
    } else {
      if (cart.items.length >= 100) {
        return apiError('Cart item limit reached', 409);
      }

      cart.items.push({
        product: productId,
        quantity,
        price: price.data,
      });
    }

    cart.total = calculateTotal(cart.items);

    await cart.save();

    return await populatedCartResponse(cart);
  } catch (error: unknown) {
    return handleCartError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAuth(request);

    await dbConnect();

    await Cart.findOneAndDelete({
      user: auth.userId,
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    return handleCartError(error);
  }
}
