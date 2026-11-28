import type {
  ApiErrorCode,
  ApiFieldError,
} from '@social-medea/shared-types'

export class ClientServiceError extends Error {
  readonly code: ApiErrorCode
  readonly fieldErrors: ApiFieldError[]

  constructor(
    code: ApiErrorCode,
    message: string,
    fieldErrors: ApiFieldError[] = []
  ) {
    super(message)

    this.name = 'ClientServiceError'
    this.code = code
    this.fieldErrors = fieldErrors
  }
}
