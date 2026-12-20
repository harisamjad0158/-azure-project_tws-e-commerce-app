import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/db';
import Product from '@/lib/models/product';
import { requireAuth } from '@/lib/auth/utils';

import {
  productCreateSchema,
  productQuerySchema,
  escapeRegex,
} from '@/lib/validation/product';

import {
  apiError,
  handleApiError,
} from '@/lib/api/errors';

interface ProductFilter {
  $or?: Array<{
    title?: RegExp;
    description?: RegExp;
  }>;
  shop_category?: string;
  categories?: { $in: string[] };
  colors?: { $in: string[] };
  price?: {
    $gte?: number;
    $lte?: number;
  };
}

export async function GET(request: NextRequest) {
  try {
    const params = new URL(request.url).searchParams;

    const parsed = productQuerySchema.safeParse(
      Object.fromEntries(params.entries())
    );

    if (!parsed.success) {
      return apiError('Invalid product query', 400);
    }

    const {
      page,
      limit,
      search,
      shop_category,
      categories,
      color,
      minPrice,
      maxPrice,
      sort,
    } = parsed.data;

    const query: ProductFilter = {};

    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');

      query.$or = [
        { title: regex },
        { description: regex },
      ];
    }

    if (shop_category) {
      query.shop_category = shop_category;
    }

    if (categories) {
      const values = categories
        .split(',')
        .map(value => value.trim())
        .filter(Boolean);

      if (values.length > 0) {
        query.categories = { $in: values };
      }
    }

    if (color) {
      const values = color
        .split(',')
        .map(value => value.trim())
        .filter(Boolean);

      if (values.length > 0) {
        query.colors = { $in: values };
      }
    }

    if (
      minPrice !== undefined ||
      maxPrice !== undefined
    ) {
      query.price = {};

      if (minPrice !== undefined) {
        query.price.$gte = minPrice;
      }

      if (maxPrice !== undefined) {
        query.price.$lte = maxPrice;
      }
    }

    const [field, order] = sort.split(':');

    const sortOptions: Record<string, 1 | -1> = {
      [field]: order === 'desc' ? -1 : 1,
      _id: 1,
    };

    await dbConnect();

    const [products, total] = await Promise.all([
      Product.find(query)
        .sort(sortOptions)
        .skip((page - 1) * limit)
        .limit(limit),
      Product.countDocuments(query),
    ]);

    return NextResponse.json({
      products,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request);

    if (auth.role !== 'admin') {
      return apiError('Forbidden', 403);
    }

    const parsed = productCreateSchema.safeParse(
      await request.json()
    );

    if (!parsed.success) {
      return apiError('Invalid product data', 400);
    }

    await dbConnect();

    const product = await Product.create(parsed.data);

    return NextResponse.json(product, { status: 201 });
  } catch (error: unknown) {
    return handleApiError(error);
  }
}
