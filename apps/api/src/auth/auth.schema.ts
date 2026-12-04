import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string()
    .trim()
    .toLowerCase()
    .email()
    .max(254),

  password: z.string()
    .min(1)
    .max(256),

  deviceName: z.string()
    .trim()
    .min(1)
    .max(150)
    .optional(),
}).strict()

export const refreshSchema = z.object({
  refreshToken: z.string()
    .regex(/^[A-Za-z0-9_-]{64}$/),
}).strict()

export type LoginRequest = z.infer<typeof loginSchema>
