import {
  calculateTotal,
  toMinorUnits,
  type PricedItem,
} from '@/lib/commerce/pricing';

export const SHIPPING_FEE = 10;
export const DEMO_TAX_FEE = 10;

export function calculateCheckoutTotal(
  items: readonly PricedItem[],
) {
  const subtotal = calculateTotal(items);

  const total = (
    Math.round(subtotal * 100) +
    toMinorUnits(SHIPPING_FEE) +
    toMinorUnits(DEMO_TAX_FEE)
  ) / 100;

  return {
    subtotal,
    shipping: SHIPPING_FEE,
    tax: DEMO_TAX_FEE,
    total,
  };
}
