import { NextRequest, NextResponse } from 'next/server';

import dbConnect from '@/lib/db';
import Order from '@/lib/models/order';
import { requireAuth } from '@/lib/auth/utils';
import { apiError } from '@/lib/api/errors';

import {
  orderIdSchema,
  orderStatusUpdateSchema,
} from '@/lib/validation/commerce';

import {
  changeOrderStatus,
  handleOrderError,
  populateOrder,
} from '@/lib/commerce/order-service';

type RouteContext = {
  params: Promise<{ orderId: string }>;
};

export async function GET(
  request: NextRequest,
  { params }: RouteContext,
) {
  try {
    const auth = await requireAuth(request);

    const id = orderIdSchema.safeParse(
      (await params).orderId,
    );

    if (!id.success) {
      return apiError('Invalid order identifier', 400);
    }

    await dbConnect();

    const order = await Order.findOne({
      _id: id.data,
      user: auth.userId,
    });

    if (!order) {
      return apiError('Order not found', 404);
    }

    return NextResponse.json(
      await populateOrder(order),
    );
  } catch (error: unknown) {
    return handleOrderError(error);
  }
}

export async function PUT(
  request: NextRequest,
  { params }: RouteContext,
) {
  try {
    const auth = await requireAuth(request);

    if (auth.role !== 'admin') {
      return apiError('Forbidden', 403);
    }

    const id = orderIdSchema.safeParse(
      (await params).orderId,
    );

    if (!id.success) {
      return apiError('Invalid order identifier', 400);
    }

    const parsed = orderStatusUpdateSchema.safeParse(
      await request.json(),
    );

    if (!parsed.success) {
      return apiError('Invalid order status payload', 400);
    }

    await dbConnect();

    const order = await changeOrderStatus(
      id.data,
      auth.userId,
      'admin',
      parsed.data.status,
    );

    return NextResponse.json(order);
  } catch (error: unknown) {
    return handleOrderError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: RouteContext,
) {
  try {
    const auth = await requireAuth(request);

    const id = orderIdSchema.safeParse(
      (await params).orderId,
    );

    if (!id.success) {
      return apiError('Invalid order identifier', 400);
    }

    await dbConnect();

    const order = await changeOrderStatus(
      id.data,
      auth.userId,
      'user',
      'cancelled',
    );

    return NextResponse.json(order);
  } catch (error: unknown) {
    return handleOrderError(error);
  }
}
