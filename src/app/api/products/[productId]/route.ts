import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import dbConnect from '@/lib/db';
import Product from '@/lib/models/product';
import { requireAuth } from '@/lib/auth/utils';

import {
  productCreateSchema,
  productUpdateSchema,
} from '@/lib/validation/product';

import {
  apiError,
  handleApiError,
} from '@/lib/api/errors';

type RouteContext = {
  params: Promise<{ productId: string }>;
};

const productIdSchema = z.string()
  .trim()
  .min(1)
  .max(200);

const pathCreateSchema = productCreateSchema
  .omit({ originalId: true })
  .extend({
    originalId: productIdSchema.optional(),
  });

export async function GET(
  request: NextRequest,
  context: RouteContext,
) {
  try {
    const id = productIdSchema.safeParse(
      (await context.params).productId
    );

    if (!id.success) {
      return apiError('Invalid product identifier', 400);
    }

    await dbConnect();

    const product = await Product.findOne({
      originalId: id.data,
    });

    if (!product) {
      return apiError('Product not found', 404);
    }

    return NextResponse.json(product);
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: RouteContext,
) {
  try {
    const auth = await requireAuth(request);

    if (auth.role !== 'admin') {
      return apiError('Forbidden', 403);
    }

    const id = productIdSchema.safeParse(
      (await context.params).productId
    );

    if (!id.success) {
      return apiError('Invalid product identifier', 400);
    }

    const parsed = pathCreateSchema.safeParse(
      await request.json()
    );

    if (!parsed.success) {
      return apiError('Invalid product data', 400);
    }

    if (
      parsed.data.originalId !== undefined &&
      parsed.data.originalId !== id.data
    ) {
      return apiError('Product identifier mismatch', 400);
    }

    await dbConnect();

    const product = await Product.create({
      ...parsed.data,
      originalId: id.data,
    });

    return NextResponse.json(product, {
      status: 201,
    });
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

export async function PUT(
  request: NextRequest,
  context: RouteContext,
) {
  try {
    const auth = await requireAuth(request);

    if (auth.role !== 'admin') {
      return apiError('Forbidden', 403);
    }

    const id = productIdSchema.safeParse(
      (await context.params).productId
    );

    if (!id.success) {
      return apiError('Invalid product identifier', 400);
    }

    const parsed = productUpdateSchema.safeParse(
      await request.json()
    );

    if (!parsed.success) {
      return apiError('Invalid product update', 400);
    }

    await dbConnect();

    const product = await Product.findOneAndUpdate(
      { originalId: id.data },
      { $set: parsed.data },
      {
        new: true,
        runValidators: true,
      },
    );

    if (!product) {
      return apiError('Product not found', 404);
    }

    return NextResponse.json(product);
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext,
) {
  try {
    const auth = await requireAuth(request);

    if (auth.role !== 'admin') {
      return apiError('Forbidden', 403);
    }

    const id = productIdSchema.safeParse(
      (await context.params).productId
    );

    if (!id.success) {
      return apiError('Invalid product identifier', 400);
    }

    await dbConnect();

    const product = await Product.findOneAndDelete({
      originalId: id.data,
    });

    if (!product) {
      return apiError('Product not found', 404);
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    return handleApiError(error);
  }
}
