import { captureError } from './error-filter'
import { err, ok } from './factories'
import { ResultPromise } from './result-promise'
import { sleep } from './timer'
import { CaughtError, ErrorConstructors, Result } from './types'

/** Returned by `retry` when its signal is aborted. The reason is in `cause`. */
export class CancelledError extends Error {
  override readonly name = 'CancelledError'
  override readonly cause: unknown

  constructor(cause: unknown) {
    super('Operation cancelled')
    this.cause = cause
  }
}

/** What the operation receives on each attempt. */
export interface RetryContext {
  /** Attempt number, starting at 1. */
  attempt: number
  /** The `signal` of the options, or one that is never aborted. */
  signal: AbortSignal
}

/** Options for `retry`. */
export interface RetryOptions<C extends ErrorConstructors = readonly []> {
  /** Total number of attempts, including the first. Defaults to 3. */
  attempts?: number
  /**
   * Wait before the next attempt, in milliseconds. A number doubles after each failure, up to
   * 30 seconds, and varies so clients do not retry together. A function returns the exact wait.
   * Defaults to 200.
   */
  delayMs?: number | ((error: CaughtError<C>, attempt: number) => number)
  /** Return `false` to stop and keep the error. By default every caught error is retried. */
  shouldRetry?: (error: CaughtError<C>, attempt: number) => boolean
  /** Error classes to catch and retry. Other errors are thrown at once. */
  errorsToCatch?: C
  /** Stops waiting and prevents new attempts when aborted. */
  signal?: AbortSignal
}

const MAX_BACKOFF = 30_000

/** Doubles the base after each attempt and picks a point in the upper half of the wait. */
function backoff(base: number, attempt: number): number {
  const delay = Math.min(base * 2 ** (attempt - 1), MAX_BACKOFF)
  return delay / 2 + (Math.random() * delay) / 2
}

/**
 * Runs an operation again when it fails, waiting longer after each failure.
 * Returns the first success, or the error of the last attempt.
 *
 * Only use it for operations that are safe to repeat: a request that timed out may have been
 * completed by the server.
 *
 * @param fn - The operation. It must throw or reject to be retried; a returned `Result` counts as success, so call `unwrap()` on it.
 * @param options - Attempts, waits, filters and cancellation.
 */
export function retry<T, const C extends ErrorConstructors = readonly []>(
  fn: (context: RetryContext) => T | Promise<T>,
  options: RetryOptions<C> = {},
): ResultPromise<T, CaughtError<C> | CancelledError> {
  return ResultPromise.from(run(fn, options))
}

async function run<T>(
  fn: (context: RetryContext) => T | Promise<T>,
  {
    attempts = 3,
    delayMs = 200,
    shouldRetry = () => true,
    errorsToCatch,
    signal = new AbortController().signal,
  }: RetryOptions<any>,
): Promise<Result<T, any>> {
  if (attempts !== Infinity && !(Number.isInteger(attempts) && attempts > 0)) {
    throw new RangeError('attempts must be a positive integer or Infinity')
  }

  for (let attempt = 1; !signal.aborted; attempt++) {
    let error: Error
    try {
      return ok(await fn({ attempt, signal }))
    } catch (thrown: unknown) {
      // This failure comes from the cancellation, so filters do not apply.
      if (signal.aborted) break
      error = captureError(thrown, errorsToCatch)
    }

    if (attempt >= attempts || !shouldRetry(error, attempt)) return err(error)
    const wait = typeof delayMs === 'function' ? delayMs(error, attempt) : backoff(delayMs, attempt)
    await sleep(wait, signal)
  }

  return err(new CancelledError(signal.reason))
}
