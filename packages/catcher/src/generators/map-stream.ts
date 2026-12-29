import { catchError } from '../core/catchers'
import { err } from '../core/factories'
import { CaughtError, ErrorConstructors, Result } from '../core/types'
import { AsyncIterableSource, catchAsyncGenerator } from './async'

/** The stream itself failed, so no more items will arrive. The original error is in `cause`. */
export class StreamError extends Error {
  override readonly name = 'StreamError'
  override readonly cause: Error

  constructor(cause: Error) {
    super(cause.message)
    this.cause = cause
  }
}

/**
 * Processes a stream one item at a time and yields one `Result` for each.
 *
 * An item that fails yields `err`, and the next one is still processed. If the stream itself
 * fails, a `StreamError` is yielded last. Stopping early closes the stream.
 *
 * @param source - An `AsyncIterable`, such as a `ReadableStream` or an async generator, or a function that creates one.
 * @param fn - Called with each item and its position. Its Promise is awaited before the next item is read.
 * @param errorsToCatch - Optional array of Error classes to catch from `fn`; other errors are thrown and close the stream.
 */
export function mapStream<T, U>(
  source: AsyncIterableSource<T>,
  fn: (item: T, index: number) => U,
): AsyncGenerator<Result<Awaited<U>, Error>, void, undefined>
export function mapStream<T, U, const C extends ErrorConstructors>(
  source: AsyncIterableSource<T>,
  fn: (item: T, index: number) => U,
  errorsToCatch: C,
): AsyncGenerator<Result<Awaited<U>, CaughtError<C> | StreamError>, void, undefined>
export async function* mapStream<T, U>(
  source: AsyncIterableSource<T>,
  fn: (item: T, index: number) => U,
  errorsToCatch?: ErrorConstructors,
): AsyncGenerator<Result<any, any>, void, undefined> {
  let index = 0

  for await (const item of catchAsyncGenerator(source)) {
    if (item.isErr()) yield err(new StreamError(item.error))
    else yield await catchError(() => fn(item.data, index++), errorsToCatch)
  }
}
