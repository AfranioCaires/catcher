import { captureError } from '../core/error-filter'
import { err, ok } from '../core/factories'
import { CaughtError, ErrorConstructors, Result } from '../core/types'

/** An asynchronous generator or a factory that creates one. */
export type AsyncGeneratorSource<Y, R, N> =
  | AsyncGenerator<Y, R, N>
  | (() => AsyncGenerator<Y, R, N>)

/**
 * Lazily wraps each yielded value in `ok`, yields one `err` for a caught rejection,
 * and preserves a successful final return value.
 *
 * If the consumer stops early and the source fails while cleaning up (in `finally`), that
 * failure is thrown to the consumer: no further `Result` can be delivered at that point.
 */
export function catchAsyncGenerator<Y, R, N>(
  source: AsyncGeneratorSource<Y, R, N>,
): AsyncGenerator<Result<Y, Error>, Result<R, Error> | undefined, N>
export function catchAsyncGenerator<Y, R, N, const C extends ErrorConstructors>(
  source: AsyncGeneratorSource<Y, R, N>,
  errorsToCatch: C,
): AsyncGenerator<Result<Y, CaughtError<C>>, Result<R, CaughtError<C>> | undefined, N>
export function catchAsyncGenerator<Y, R, N>(
  source: AsyncGeneratorSource<Y, R, N>,
  errorsToCatch?: ErrorConstructors,
): AsyncGenerator<Result<Y, Error>, Result<R, Error> | undefined, N>
export async function* catchAsyncGenerator<Y, R, N>(
  source: AsyncGeneratorSource<Y, R, N>,
  errorsToCatch?: ErrorConstructors,
): AsyncGenerator<Result<Y, any>, Result<R, any> | undefined, N> {
  let generator: AsyncGenerator<Y, R, N>

  try {
    generator = typeof source === 'function' ? source() : source
  } catch (error: unknown) {
    yield err(captureError(error, errorsToCatch))
    return undefined
  }

  let completed = false

  try {
    let nextValue: N | undefined

    while (true) {
      let step: IteratorResult<Y, R>

      try {
        step = await generator.next(nextValue as N)
      } catch (error: unknown) {
        yield err(captureError(error, errorsToCatch))
        return undefined
      }

      if (step.done) {
        completed = true
        return ok(step.value)
      }

      nextValue = yield ok(step.value)
    }
  } finally {
    if (!completed) await generator.return(undefined as R)
  }
}
