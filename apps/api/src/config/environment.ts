import { z } from 'zod'

const environmentSchema = z.object({
  NODE_ENV: z.enum([
    'development',
    'test',
    'production',
  ]).default('development'),

  HOST: z.string().min(1).default('127.0.0.1'),

  PORT: z.coerce.number()
    .int()
    .min(1)
    .max(65535)
    .default(3001),

  DATABASE_URL: z.string()
    .min(1)
    .refine(
      value => /^postgres(ql)?:\/\//.test(value),
      'A PostgreSQL connection URL is required.'
    ),
})

export function loadEnvironment() {
  const result = environmentSchema.safeParse(process.env)

  if (!result.success) {
    const fields = result.error.issues
      .map(issue => issue.path.join('.'))
      .join(', ')

    throw new Error(
      `Invalid environment configuration: ${fields}`
    )
  }

  return result.data
}
