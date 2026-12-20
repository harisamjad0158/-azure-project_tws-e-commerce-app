import { NextRequest, NextResponse } from 'next/server';
import User from '@/lib/models/user';
import dbConnect from '@/lib/db';
import { generateToken } from '@/lib/auth/utils';
import { registerSchema } from '@/lib/validation/auth';
import { apiError } from '@/lib/api/errors';
import {
  SESSION_COOKIE,
  sessionCookieOptions,
} from '@/lib/auth/session';

export async function POST(request: NextRequest) {
  try {
    const parsed = registerSchema.safeParse(
      await request.json(),
    );

    if (!parsed.success) {
      return apiError('Invalid registration payload', 400);
    }

    await dbConnect();

    const existing = await User.findOne({
      email: parsed.data.email,
    });

    if (existing) {
      return apiError('User already exists', 409);
    }

    const user = await User.create({
      ...parsed.data,
      role: 'user',
    });

    const token = await generateToken({
      userId: user._id.toString(),
      role: 'user',
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    }, { status: 201 });

    response.cookies.set(
      SESSION_COOKIE,
      token,
      sessionCookieOptions(),
    );

    response.headers.set('Cache-Control', 'no-store');

    return response;
  } catch (error: unknown) {
    if (error instanceof SyntaxError) {
      return apiError('Invalid JSON payload', 400);
    }

    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    ) {
      return apiError('User already exists', 409);
    }

    return apiError('Registration failed', 500);
  }
}
