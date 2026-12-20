import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import dbConnect from '@/lib/db';
import Product from '@/lib/models/product';
import { apiError, handleApiError } from '@/lib/api/errors';

const categoryMap = new Map<string, string>([
  ['electronics', 'gadgets'],
  ['gadgets', 'gadgets'],
  ['medicine', 'medicine'],
  ['grocery', 'grocery'],
  ['clothing', 'clothing'],
  ['furniture', 'furniture'],
  ['books', 'books'],
  ['beauty', 'makeup'],
  ['makeup', 'makeup'],
  ['bags', 'bags'],
  ['snacks', 'grocery'],
  ['bakery', 'bakery'],
]);

const categorySchema = z.string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9 _-]*$/);

export async function GET(request: NextRequest) {
  try {
    const params = new URL(request.url).searchParams;

    const parsed = categorySchema.safeParse(
      params.get('category') || 'electronics',
    );

    if (!parsed.success) {
      return apiError('Invalid category', 400);
    }

    const category =
      categoryMap.get(parsed.data) ?? parsed.data;

    const query: { shop_category?: string } = {};

    if (category !== 'all') {
      query.shop_category = category;
    }

    await dbConnect();

    const products = await Product.aggregate([
      { $match: query },
      {
        $addFields: {
          score: {
            $multiply: [
              { $ifNull: ['$rating', 0] },
              {
                $add: [
                  { $ifNull: ['$sales', 0] },
                  1,
                ],
              },
            ],
          },
        },
      },
      { $sort: { score: -1, _id: 1 } },
      { $limit: 8 },
    ]);

    return NextResponse.json(products);
  } catch (error: unknown) {
    return handleApiError(error);
  }
}
