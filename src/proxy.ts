import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAuthenticated } from '@/lib/auth/utils';
import { safeRedirect } from '@/lib/auth/redirect';

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const auth = await isAuthenticated(request);

  const matches = (route: string) =>
    pathname === route ||
    pathname.startsWith(`${route}/`);

  const protectedPage = [
    '/checkout',
    '/profile',
    '/admin',
  ].some(matches);

  const authPage =
    matches('/login') || matches('/register');

  if (protectedPage && !auth) {
    const destination = new URL('/login', request.url);

    destination.searchParams.set(
      'redirect',
      pathname + request.nextUrl.search,
    );

    return NextResponse.redirect(destination);
  }

  if (authPage && auth) {
    return NextResponse.redirect(
      new URL(
        safeRedirect(
          request.nextUrl.searchParams.get('redirect'),
        ),
        request.url,
      ),
    );
  }

  if (matches('/admin') && auth?.role !== 'admin') {
    return NextResponse.redirect(
      new URL('/', request.url),
    );
  }

  const headers = new Headers(request.headers);

  headers.delete('x-user-id');
  headers.delete('x-user-role');

  return NextResponse.next({
    request: { headers },
  });
}

export const config = {
  matcher: [
    '/checkout/:path*',
    '/profile/:path*',
    '/admin/:path*',
    '/login',
    '/register',
  ],
};
