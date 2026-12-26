import { ErrorConstructors } from './types'

/** Returns whether a thrown value should be captured by the configured error classes. */
export function shouldCatchError(error: unknown, errorsToCatch?: ErrorConstructors): boolean {
  return (
    !errorsToCatch ||
    errorsToCatch.length === 0 ||
    errorsToCatch.some((constructor) => error instanceof constructor)
  )
}
