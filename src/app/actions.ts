'use server';

import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/auth/utils';
import {
  SESSION_COOKIE,
  expiredCookieOptions,
} from '@/lib/auth/session';

export async function removeCookies() {
  const store = await cookies();

  store.set(
    SESSION_COOKIE,
    '',
    expiredCookieOptions(),
  );
}

export async function authenticated() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;

  return token
    ? Boolean(await verifyToken(token))
    : false;
}
