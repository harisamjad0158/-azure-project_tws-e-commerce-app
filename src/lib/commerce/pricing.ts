import {
  moneySchema,
  quantitySchema,
} from '@/lib/validation/commerce';

export interface PricedItem {
  price: number;
  quantity: number;
}

export function toMinorUnits(price: number): number {
  const validated = moneySchema.parse(price);

  const cents = Math.round(
    (validated + Number.EPSILON) * 100,
  );

  if (!Number.isSafeInteger(cents)) {
    throw new Error('Invalid monetary value');
  }

  return cents;
}

export function calculateTotal(
  items: readonly PricedItem[],
): number {
  let total = 0;

  for (const item of items) {
    const quantity = quantitySchema.parse(item.quantity);

    total += toMinorUnits(item.price) * quantity;

    if (!Number.isSafeInteger(total)) {
      throw new Error('Invalid monetary total');
    }
  }

  return total / 100;
}

export function hasAvailableStock(
  quantity: number,
  stock: number,
): boolean {
  return (
    quantitySchema.safeParse(quantity).success &&
    Number.isSafeInteger(stock) &&
    stock >= quantity
  );
}
