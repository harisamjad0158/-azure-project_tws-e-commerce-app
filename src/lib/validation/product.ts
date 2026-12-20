import { z } from 'zod';

const textField = z.string().trim().min(1).max(200);
const textArray = z.array(textField).max(100);
const price = z.number().finite().nonnegative();

export const productCreateSchema = z.strictObject({
  originalId: textField,
  title: textField,
  description: z.string().trim().min(1).max(10000),
  price,
  oldPrice: price.optional(),
  amount: z.number().int().nonnegative(),
  shop_category: textField,
  categories: textArray.optional(),
  image: z.array(z.string().min(1).max(2048)).max(30).optional(),
  rating: z.number().min(0).max(5).optional(),
  sales: z.number().int().nonnegative().optional(),
  unit_of_measure: textField.optional(),
  colors: textArray.optional(),
  sizes: textArray.optional(),
});

export const productUpdateSchema = productCreateSchema
  .omit({ originalId: true })
  .partial()
  .refine(
    (value) => Object.keys(value).length > 0,
    { message: 'At least one field is required' },
  );

const optionalPrice = z.preprocess(
  (value) =>
    value === '' || value === null
      ? undefined
      : value,
  z.union([
    z.number(),
    z.string().trim().min(1).transform(Number),
  ]).pipe(price).optional(),
);

export const productQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(200).optional(),
  shop_category: textField.optional(),
  categories: z.string().max(1000).optional(),
  color: z.string().trim().min(1).max(1000).optional(),
  minPrice: optionalPrice,
  maxPrice: optionalPrice,
  sort: z.enum([
    'createdAt:asc',
    'createdAt:desc',
    'price:asc',
    'price:desc',
    'rating:asc',
    'rating:desc',
    'title:asc',
    'title:desc',
    'sales:asc',
    'sales:desc',
  ]).default('createdAt:desc'),
}).refine(
  ({ minPrice, maxPrice }) =>
    minPrice === undefined ||
    maxPrice === undefined ||
    minPrice <= maxPrice,
  { message: 'Invalid price range' },
);

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
