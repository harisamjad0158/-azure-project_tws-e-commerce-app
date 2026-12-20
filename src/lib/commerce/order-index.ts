import Order from '@/lib/models/order';

let initialization: Promise<void> | undefined;

export function ensureCheckoutIndex(): Promise<void> {
  if (!initialization) {
    initialization = Order.collection.createIndex(
      { user: 1, idempotencyKey: 1 },
      {
        unique: true,
        name: 'unique_user_checkout_request',
        partialFilterExpression: {
          idempotencyKey: { $type: 'string' },
        },
      },
    ).then(() => undefined).catch(error => {
      initialization = undefined;
      throw error;
    });
  }

  return initialization;
}
