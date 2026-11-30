import type { ArchiveErrorCode } from './domain'

/** Error that can cross the worker boundary as a stable code + sanitized detail. */
export class Web7zError extends Error {
  readonly code: ArchiveErrorCode
  readonly detail?: string

  constructor(code: ArchiveErrorCode, message: string, detail?: string) {
    super(message)
    this.name = 'Web7zError'
    this.code = code
    this.detail = detail
  }
}

export function toWeb7zError(error: unknown): Web7zError {
  if (error instanceof Web7zError) return error
  if (error instanceof Error) {
    return new Web7zError('INTERNAL_ERROR', error.message || error.name)
  }
  return new Web7zError('INTERNAL_ERROR', String(error))
}
