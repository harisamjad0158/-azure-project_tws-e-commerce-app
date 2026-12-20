import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { checkoutSchema } from '@/lib/validation/commerce';

type CheckoutInput = z.infer<typeof checkoutSchema>;

export const idempotencyKeySchema = z.string().uuid();

export function checkoutFingerprint(
  input: CheckoutInput,
): string {
  const canonical = {
    shippingAddress: input.shippingAddress,
    billingAddress: input.billingAddress,
    paymentMethod: input.paymentMethod,
    items: input.items
      .map(item => ({
        productId: item.productId,
        quantity: item.quantity,
      }))
      .sort((a, b) =>
        a.productId < b.productId ? -1 :
        a.productId > b.productId ? 1 : 0
      ),
  };

  return createHash('sha256')
    .update(JSON.stringify(canonical))
    .digest('hex');
}
