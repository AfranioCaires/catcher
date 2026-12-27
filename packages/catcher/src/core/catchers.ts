import { captureError } from './error-filter'
import { err, ok } from './factories'
import { CaughtError, ErrorConstructors, Result } from './types'

/**
 * Executes a Promise or a function that returns a value or Promise and wraps its outcome in a Result.
 * @param promiseOrFn The Promise or function to execute.
 * @param errorsToCatch Optional array of Error classes to catch.
 */
export async function catchError<T>(promise: Promise<T>): Promise<Result<T, Error>>
export async function catchError<T, const C extends ErrorConstructors>(
  promise: Promise<T>,
  errorsToCatch: C,
): Promise<Result<T, CaughtError<C>>>
export async function catchError<T>(fn: () => T | Promise<T>): Promise<Result<T, Error>>
export async function catchError<T, const C extends ErrorConstructors>(
  fn: () => T | Promise<T>,
  errorsToCatch: C,
): Promise<Result<T, CaughtError<C>>>
export async function catchError<T>(
  promiseOrFn: Promise<T> | (() => T | Promise<T>),
  errorsToCatch?: ErrorConstructors,
): Promise<Result<T, Error>>
/**
 * Executes a promise or a function and wraps the outcome in a `Result`, optionally catching only specified error classes.
 *
 * @param promiseOrFn - A `Promise` or a function that returns either a value or a `Promise` of a value.
 * @param errorsToCatch - Optional array of `Error` constructor functions; if omitted or empty, caught errors are wrapped. If provided, only errors that are instances of any of these classes are wrapped; other errors are rethrown.
 * @returns A `Result` that is `ok(value)` when the operation succeeds, or `err(error)` when a caught error is thrown.
 */
export async function catchError<T>(
  promiseOrFn: Promise<T> | (() => T | Promise<T>),
  errorsToCatch?: ErrorConstructors,
): Promise<Result<T, any>> {
  try {
    const data = await (typeof promiseOrFn === 'function' ? promiseOrFn() : promiseOrFn)
    return ok(data)
  } catch (error: unknown) {
    return err(captureError(error, errorsToCatch))
  }
}

/** Error returned by `catchErrorWithTimeout` when the operation does not settle in time. */
export class TimeoutError extends Error {
  override readonly name = 'TimeoutError'
}

/** Largest delay supported by `setTimeout`; anything above it would fire almost immediately. */
const MAX_TIMER_DELAY = 2 ** 31 - 1

/**
 * Execute an operation with a timeout and return its outcome wrapped in a `Result`.
 *
 * A function receives an `AbortSignal` that is aborted when the time runs out, so it can stop its work.
 * A Promise that has already started cannot be cancelled: it keeps running and its outcome is ignored.
 *
 * @param promiseOrFn - A Promise or a function that receives an `AbortSignal` and returns a value or a Promise.
 * @param timeoutMs - Maximum time to wait in milliseconds before the operation is considered timed out. `Infinity` and values above the timer limit (2^31 - 1, about 24.8 days) never time out.
 * @param errorsToCatch - Optional array of Error classes to catch. Timeouts are always returned as `err`; other non-matching errors are rethrown.
 * @returns A `Result` that is `ok(value)` when the operation completes successfully, or `err(error)` when a selected error is thrown or the timeout elapses. Timeouts are `TimeoutError` instances.
 */
export async function catchErrorWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<Result<T, Error>>
export async function catchErrorWithTimeout<T, const C extends ErrorConstructors>(
  promise: Promise<T>,
  timeoutMs: number,
  errorsToCatch: C,
): Promise<Result<T, CaughtError<C> | TimeoutError>>
export async function catchErrorWithTimeout<T>(
  fn: (signal: AbortSignal) => T | Promise<T>,
  timeoutMs: number,
): Promise<Result<T, Error>>
export async function catchErrorWithTimeout<T, const C extends ErrorConstructors>(
  fn: (signal: AbortSignal) => T | Promise<T>,
  timeoutMs: number,
  errorsToCatch: C,
): Promise<Result<T, CaughtError<C> | TimeoutError>>
export async function catchErrorWithTimeout<T>(
  promiseOrFn: Promise<T> | ((signal: AbortSignal) => T | Promise<T>),
  timeoutMs: number,
  errorsToCatch?: ErrorConstructors,
): Promise<Result<T, Error>>
export async function catchErrorWithTimeout<T>(
  promiseOrFn: Promise<T> | ((signal: AbortSignal) => T | Promise<T>),
  timeoutMs: number,
  errorsToCatch?: ErrorConstructors,
): Promise<Result<T, any>> {
  const controller = new AbortController()
  let timeoutId: ReturnType<typeof setTimeout> | undefined

  try {
    const promise =
      typeof promiseOrFn === 'function'
        ? Promise.resolve().then(() => promiseOrFn(controller.signal))
        : Promise.resolve(promiseOrFn)

    const timeoutPromise = new Promise<never>((_, reject) => {
      if (timeoutMs > MAX_TIMER_DELAY) return
      timeoutId = setTimeout(() => {
        const error = new TimeoutError(`Operation timed out after ${timeoutMs}ms`)
        // Reject first so the timeout wins over the failure caused by aborting.
        reject(error)
        controller.abort(error)
      }, timeoutMs)
    })

    try {
      return ok(await Promise.race([promise, timeoutPromise]))
    } catch (error: unknown) {
      return err(error instanceof TimeoutError ? error : captureError(error, errorsToCatch))
    }
  } finally {
    clearTimeout(timeoutId)
  }
}

/**
 * Executes a synchronous function and wraps its outcome in a Result.
 * @param fn The function to execute.
 * @param errorsToCatch Optional array of Error classes to catch.
 */
export function catchErrorSync<T>(fn: () => T): Result<T, Error>
export function catchErrorSync<T, const C extends ErrorConstructors>(
  fn: () => T,
  errorsToCatch: C,
): Result<T, CaughtError<C>>
export function catchErrorSync<T>(fn: () => T, errorsToCatch?: ErrorConstructors): Result<T, Error>
export function catchErrorSync<T>(fn: () => T, errorsToCatch?: ErrorConstructors): Result<T, any> {
  try {
    const data = fn()
    return ok(data)
  } catch (error: unknown) {
    return err(captureError(error, errorsToCatch))
  }
}
