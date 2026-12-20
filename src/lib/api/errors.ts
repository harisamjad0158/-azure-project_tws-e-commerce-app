import { NextResponse } from 'next/server';

export function apiError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export function handleApiError(error: unknown) {
  if (
    error instanceof Error &&
    error.message === 'Authentication required'
  ) {
    return apiError('Authentication required', 401);
  }

  if (error instanceof SyntaxError) {
    return apiError('Invalid JSON payload', 400);
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  ) {
    return apiError('Product already exists', 409);
  }

  if (
    error instanceof Error &&
    error.name === 'ValidationError'
  ) {
    return apiError('Invalid product data', 400);
  }

  return apiError('Internal Server Error', 500);
}
