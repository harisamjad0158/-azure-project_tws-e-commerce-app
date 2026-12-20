import { NextResponse } from 'next/server';
import { z } from 'zod';

import dbConnect from '@/lib/db';
import Product from '@/lib/models/product';
import { apiError, handleApiError } from '@/lib/api/errors';

const slugSchema = z.string()
  .trim()
  .min(1)
  .max(200);

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const parsed = slugSchema.safeParse(
      (await params).slug,
    );

    if (!parsed.success) {
      return apiError('Invalid product identifier', 400);
    }

    const slug = parsed.data;

    await dbConnect();

    let product = await Product.findOne({
      originalId: slug,
    });

    if (!product && /^[0-9a-fA-F]{24}$/.test(slug)) {
      product = await Product.findById(slug);
    }

    if (!product) {
      return apiError('Product not found', 404);
    }

    return NextResponse.json(product);
  } catch (error: unknown) {
    return handleApiError(error);
  }
}
