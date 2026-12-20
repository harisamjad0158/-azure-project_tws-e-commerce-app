const STORAGE_KEY = 'easyshop.checkout.request';

interface PendingRequest {
  fingerprint: string;
  key: string;
}

export async function getCheckoutKey(
  payload: unknown,
): Promise<string> {
  const encoded = new TextEncoder().encode(
    JSON.stringify(payload),
  );

  const digest = await crypto.subtle.digest(
    'SHA-256',
    encoded,
  );

  const fingerprint = Array.from(
    new Uint8Array(digest),
    byte => byte.toString(16).padStart(2, '0'),
  ).join('');

  const stored = sessionStorage.getItem(STORAGE_KEY);

  if (stored) {
    try {
      const previous = JSON.parse(stored) as PendingRequest;

      if (
        previous.fingerprint === fingerprint &&
        typeof previous.key === 'string' &&
        /^[a-f0-9-]{36}$/i.test(previous.key)
      ) {
        return previous.key;
      }
    } catch {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  }

  const key = crypto.randomUUID();

  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ fingerprint, key }),
  );

  return key;
}

export function clearCheckoutKey(): void {
  sessionStorage.removeItem(STORAGE_KEY);
}
