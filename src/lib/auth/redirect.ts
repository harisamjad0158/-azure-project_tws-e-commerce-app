export function safeRedirect(
  destination: string | null | undefined,
): string {
  if (
    !destination ||
    !destination.startsWith('/') ||
    destination.startsWith('//') ||
    /[\\\u0000-\u0020\u007f]/.test(destination)
  ) {
    return '/';
  }

  try {
    const base = 'https://easyshop.invalid';
    const target = new URL(destination, base);

    if (
      target.origin !== base ||
      target.pathname.startsWith('//')
    ) {
      return '/';
    }

    return target.pathname + target.search + target.hash;
  } catch {
    return '/';
  }
}
