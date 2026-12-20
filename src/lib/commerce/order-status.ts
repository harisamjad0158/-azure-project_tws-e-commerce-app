import type {
  OrderStatus,
} from '@/lib/validation/commerce';

const transitions: Record<
  OrderStatus,
  readonly OrderStatus[]
> = {
  pending: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

export function canTransitionOrder(
  current: OrderStatus,
  next: OrderStatus,
): boolean {
  return transitions[current]?.includes(next) ?? false;
}
