import { z } from 'zod';

const emailSchema = z.string()
  .trim()
  .toLowerCase()
  .email()
  .max(254);

const passwordSchema = z.string()
  .min(8)
  .refine(
    value => new TextEncoder().encode(value).length <= 72,
    { message: 'Password exceeds bcrypt byte limit' },
  );

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string()
    .min(1)
    .refine(
      value => new TextEncoder().encode(value).length <= 72,
    ),
});

export const registerSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  password: passwordSchema,
});
