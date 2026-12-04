import { BadRequestException } from '@nestjs/common'
import { z } from 'zod'

export function validate<T extends z.ZodType>(
  schema: T,
  input: unknown
): z.output<T> {
  const result = schema.safeParse(input)

  if (!result.success) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Please correct the invalid fields.',
      fieldErrors: result.error.issues.map(issue => ({
        field: issue.path.map(String).join('.'),
        code: issue.code,
        message: issue.message,
      })),
    })
  }

  return result.data
}
