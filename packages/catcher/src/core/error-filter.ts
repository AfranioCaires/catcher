import { ErrorConstructors } from './types'

function describeThrown(value: unknown): string {
  if (typeof value === 'string') return value
  try {
    const message = (value as { message?: unknown } | null | undefined)?.message
    return typeof message === 'string' ? message : `Non-Error value thrown: ${String(value)}`
  } catch {
    // Getters and objects without a prototype can throw while being read.
    return 'Non-Error value thrown'
  }
}

/** Wraps a thrown value that is not an `Error`. The original value is available in `cause`. */
export class UnknownError extends Error {
  override readonly name = 'UnknownError'
  override readonly cause: unknown

  constructor(cause: unknown) {
    super(describeThrown(cause))
    this.cause = cause
  }
}

/**
 * Returns the caught value as an `Error`, wrapping it in `UnknownError` when needed.
 * Throws the original value when the configured error classes do not select it.
 */
export function captureError(thrown: unknown, errorsToCatch?: ErrorConstructors): Error {
  const error = thrown instanceof Error ? thrown : new UnknownError(thrown)
  if (
    !errorsToCatch ||
    errorsToCatch.length === 0 ||
    errorsToCatch.some((constructor) => error instanceof constructor)
  ) {
    return error
  }
  throw thrown
}
