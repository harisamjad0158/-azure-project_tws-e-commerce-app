import { z } from 'zod';

export const productIdSchema = z.string()
  .trim()
  .min(1)
  .max(200);

export const quantitySchema = z.number()
  .int()
  .min(1)
  .max(100);

export const moneySchema = z.number()
  .finite()
  .min(0)
  .max(1000000);

export const cartItemSchema = z.strictObject({
  productId: productIdSchema,
  quantity: quantitySchema,

  // Accepted for legacy frontend compatibility.
  // Never used as the authoritative price.
  price: moneySchema.optional(),
});

export const cartQuantitySchema = z.strictObject({
  quantity: quantitySchema,
});

export const orderIdSchema = z.string()
  .regex(/^[a-fA-F0-9]{24}$/);

export const orderStatusSchema = z.enum([
  'pending',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
]);

export const orderStatusUpdateSchema = z.strictObject({
  status: orderStatusSchema,
});

export const orderPaginationSchema = z.object({
  page: z.coerce.number()
    .int()
    .min(1)
    .max(10000)
    .default(1),

  limit: z.coerce.number()
    .int()
    .min(1)
    .max(100)
    .default(5),
});

export const checkoutAddressSchema = z.object({
  title: z.string().trim().min(1).max(200),
  streetAddress: z.string().trim().min(1).max(300),
  city: z.string().trim().min(1).max(100),
  zip: z.string().trim().min(1).max(20),
  country: z.string().trim().min(1).max(100),
});

export const checkoutSchema = z.strictObject({
  shippingAddress: checkoutAddressSchema,
  billingAddress: checkoutAddressSchema,

  paymentMethod: z.string()
    .trim()
    .min(1)
    .max(50),

  items: z.array(cartItemSchema)
    .min(1)
    .max(100),

  // Legacy client total; never trusted.
  total: moneySchema.optional(),
}).refine(
  ({ items }) =>
    new Set(items.map(item => item.productId)).size
      === items.length,
  { message: 'Duplicate order items are not allowed' },
);

export type OrderStatus = z.infer<typeof orderStatusSchema>;
