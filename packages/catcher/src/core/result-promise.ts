import { err, ok } from './factories'
import { Result } from './types'

/** A Result, or a Promise of one. */
export type MaybeAsyncResult<T, E> = Result<T, E> | PromiseLike<Result<T, E>>

function step(
  promise: Promise<Result<any, any>>,
  fn: (result: Result<any, any>) => Promise<any>,
): ResultPromise<any, any> {
  return ResultPromise.from(promise.then(fn))
}

/**
 * A Promise of a `Result` with the methods of the `Result`, so async steps can be chained before `await`.
 *
 * Each step waits for the previous one, and for the Promise returned by its own callback.
 * As in a `Result`, an error thrown by a callback is not captured: it rejects the Promise.
 * Return `catchError(...)` from `andThen` for a step that may fail.
 */
export class ResultPromise<T, E = Error> extends Promise<Result<T, E>> {
  /** `then`, `catch` and `finally` return regular Promises. */
  static override get [Symbol.species](): PromiseConstructor {
    return Promise
  }

  /** Adds the chaining methods to a `Result` or to a Promise of one. */
  static from<T, E>(result: MaybeAsyncResult<T, E>): ResultPromise<T, E> {
    return new ResultPromise((resolve) => resolve(result))
  }

  /** Transforms the data, waiting for the function if it is async. */
  map<U>(fn: (data: T) => U): ResultPromise<Awaited<U>, E> {
    return step(this, async (result) => (result.isOk() ? ok(await fn(result.data)) : result))
  }

  /** Transforms the error, waiting for the function if it is async. */
  mapErr<F>(fn: (error: E) => F): ResultPromise<T, Awaited<F>> {
    return step(this, async (result) => (result.isErr() ? err(await fn(result.error)) : result))
  }

  /** Continues with another operation that returns a `Result` or a Promise of one. */
  andThen<U, F>(fn: (data: T) => MaybeAsyncResult<U, F>): ResultPromise<U, E | F> {
    return step(this, async (result) => (result.isOk() ? fn(result.data) : result))
  }

  /** Alias for `andThen`. */
  flatMap<U, F>(fn: (data: T) => MaybeAsyncResult<U, F>): ResultPromise<U, E | F> {
    return this.andThen(fn)
  }

  /** Recovers from an error with another `Result` or a Promise of one. */
  orElse<U, F>(fn: (error: E) => MaybeAsyncResult<U, F>): ResultPromise<T | U, F> {
    return step(this, async (result) => (result.isErr() ? fn(result.error) : result))
  }

  /** Runs a side effect on success and waits for it. The `Result` does not change. */
  tap(fn: (data: T) => unknown): ResultPromise<T, E> {
    return step(this, async (result) => {
      if (result.isOk()) await fn(result.data)
      return result
    })
  }

  /** Runs a side effect on failure and waits for it. The `Result` does not change. */
  tapErr(fn: (error: E) => unknown): ResultPromise<T, E> {
    return step(this, async (result) => {
      if (result.isErr()) await fn(result.error)
      return result
    })
  }

  /** Handles both states and resolves to the value of the handler. */
  match<A, B>(handlers: {
    ok: (data: T) => A
    err: (error: E) => B
  }): Promise<Awaited<A> | Awaited<B>> {
    return this.then((result): any => result.match(handlers))
  }

  /** Resolves to the data, or to the fallback on failure. */
  getOrElse<D>(defaultValue: D): Promise<T | D> {
    return this.then((result) => result.getOrElse(defaultValue))
  }

  /** Resolves to the data, or to a fallback computed from the error. */
  getOrElseWith<D>(fn: (error: E) => D): Promise<T | Awaited<D>> {
    return this.then((result): any => result.getOrElseWith(fn))
  }

  /** Resolves to the data, or rejects with the error. */
  unwrap(): Promise<T> {
    return this.then((result) => result.unwrap())
  }
}
