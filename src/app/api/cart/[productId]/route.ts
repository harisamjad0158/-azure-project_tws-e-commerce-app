import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/db';
import Cart from '@/lib/models/cart';
import Product from '@/lib/models/product';
import { requireAuth } from '@/lib/auth/utils';
import { apiError } from '@/lib/api/errors';
import {
  productIdSchema,
  cartQuantitySchema,
  moneySchema,
} from '@/lib/validation/commerce';
import {
  calculateTotal,
  hasAvailableStock,
} from '@/lib/commerce/pricing';
import {
  handleCartError,
} from '@/lib/commerce/cart-service';

type RouteContext = {
  params: Promise<{ productId: string }>;
};

export async function PUT(
  request: NextRequest,
  { params }: RouteContext,
) {
  try {
    const auth = await requireAuth(request);

    const id = productIdSchema.safeParse(
      (await params).productId,
    );

    if (!id.success) {
      return apiError('Invalid product identifier', 400);
    }

    const parsed = cartQuantitySchema.safeParse(
      await request.json(),
    );

    if (!parsed.success) {
      return apiError('Invalid quantity payload', 400);
    }

    const { quantity } = parsed.data;

    await dbConnect();

    const cart = await Cart.findOne({
      user: auth.userId,
    });

    if (!cart) {
      return apiError('Cart not found', 404);
    }

    const item = cart.items.find(
      item => item.product === id.data,
    );

    if (!item) {
      return apiError('Item not found in cart', 404);
    }

    const product = await Product.findOne({
      originalId: id.data,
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

    item.quantity = quantity;
    item.price = price.data;

    cart.total = calculateTotal(cart.items);

    await cart.save();

    return NextResponse.json(cart);
  } catch (error: unknown) {
    return handleCartError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: RouteContext,
) {
  try {
    const auth = await requireAuth(request);

    const id = productIdSchema.safeParse(
      (await params).productId,
    );

    if (!id.success) {
      return apiError('Invalid product identifier', 400);
    }

    await dbConnect();

    const cart = await Cart.findOne({
      user: auth.userId,
    });

    if (!cart) {
      return apiError('Cart not found', 404);
    }

    const remaining = cart.items.filter(
      item => item.product !== id.data,
    );

    if (remaining.length === cart.items.length) {
      return NextResponse.json(cart);
    }

    cart.items = remaining;
    cart.total = calculateTotal(cart.items);

    await cart.save();

    return NextResponse.json(cart);
  } catch (error: unknown) {
    return handleCartError(error);
  }
}
