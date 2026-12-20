import { NextResponse } from 'next/server';
import {
  SESSION_COOKIE,
  expiredCookieOptions,
} from '@/lib/auth/session';

export async function POST() {
  const response = NextResponse.json({
    success: true,
  });

  response.cookies.set(
    SESSION_COOKIE,
    '',
    expiredCookieOptions(),
  );

  response.headers.set('Cache-Control', 'no-store');

  return response;
}
