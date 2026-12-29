import { captureError } from '../core/error-filter'
import { err, ok } from '../core/factories'
import { CaughtError, ErrorConstructors, Result } from '../core/types'

/** An asynchronous generator or a factory that creates one. */
export type AsyncGeneratorSource<Y, R, N> =
  | AsyncGenerator<Y, R, N>
  | (() => AsyncGenerator<Y, R, N>)

/** Any asynchronous stream, such as a `ReadableStream`, or a factory that creates one. */
export type AsyncIterableSource<Y> = AsyncIterable<Y> | (() => AsyncIterable<Y>)

/**
 * Accepts an async generator or any `AsyncIterable`, such as the `ReadableStream` of a response.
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
export function catchAsyncGenerator<Y>(
  source: AsyncIterableSource<Y>,
): AsyncGenerator<Result<Y, Error>, Result<unknown, Error> | undefined, unknown>
export function catchAsyncGenerator<Y, const C extends ErrorConstructors>(
  source: AsyncIterableSource<Y>,
  errorsToCatch: C,
): AsyncGenerator<Result<Y, CaughtError<C>>, Result<unknown, CaughtError<C>> | undefined, unknown>
export function catchAsyncGenerator<Y>(
  source: AsyncIterableSource<Y>,
  errorsToCatch?: ErrorConstructors,
): AsyncGenerator<Result<Y, Error>, Result<unknown, Error> | undefined, unknown>
export async function* catchAsyncGenerator<Y>(
  source: AsyncIterableSource<Y>,
  errorsToCatch?: ErrorConstructors,
): AsyncGenerator<Result<Y, any>, any, any> {
  let iterator: AsyncIterator<Y>

  try {
    iterator = (typeof source === 'function' ? source() : source)[Symbol.asyncIterator]()
  } catch (error: unknown) {
    yield err(captureError(error, errorsToCatch))
    return undefined
  }

  let completed = false

  try {
    let nextValue: unknown

    while (true) {
      let step: IteratorResult<Y>

      try {
        step = await iterator.next(nextValue as any)
      } catch (error: unknown) {
        // A source that failed is already closed.
        completed = true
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
    if (!completed) await iterator.return?.()
  }
}
