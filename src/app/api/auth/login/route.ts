import { NextRequest, NextResponse } from 'next/server';
import User from '@/lib/models/user';
import dbConnect from '@/lib/db';
import { generateToken } from '@/lib/auth/utils';
import { loginSchema } from '@/lib/validation/auth';
import { apiError } from '@/lib/api/errors';
import {
  SESSION_COOKIE,
  sessionCookieOptions,
} from '@/lib/auth/session';

export async function POST(request: NextRequest) {
  try {
    const parsed = loginSchema.safeParse(
      await request.json(),
    );

    if (!parsed.success) {
      return apiError('Invalid login payload', 400);
    }

    await dbConnect();

    const user = await User.findOne({
      email: parsed.data.email,
    }).select('+password');

    if (
      !user ||
      !(await user.matchPassword(parsed.data.password))
    ) {
      return apiError('Invalid credentials', 401);
    }

    const token = await generateToken({
      userId: user._id.toString(),
      role: user.role,
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });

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

    return apiError('Authentication failed', 500);
  }
}
