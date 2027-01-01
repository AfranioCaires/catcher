import { catchErrorSync, catchError } from '../core/catchers'
import { err, ok } from '../core/factories'
import { ResultPromise } from '../core/result-promise'
import { CaughtError, ErrorConstructors, Result } from '../core/types'

/**
 * Converts a nullable value (null or undefined) into a Result.
 * @param value The value to check.
 * @param error The error to return if the value is null or undefined.
 */
export function fromNullable<T, E>(value: T | null | undefined, error: E): Result<T, E> {
  return value === null || value === undefined ? err(error) : ok(value)
}

/**
 * Converts a synchronous function that may throw into a function that returns a `Result`.
 *
 * @param fn - The synchronous function to wrap.
 * @param errorsToCatch - Optional array of `Error` constructors to restrict which thrown errors are caught; if omitted, all thrown errors are converted into `err`.
 * @returns A Result-producing function. Without filters the error is `Error`; with filters it is inferred from the provided constructors.
 */
export function fromThrowable<T, Args extends any[] = any[]>(
  fn: (...args: Args) => T,
): (...args: Args) => Result<T, Error>
export function fromThrowable<T, Args extends any[], const C extends ErrorConstructors>(
  fn: (...args: Args) => T,
  errorsToCatch: C,
): (...args: Args) => Result<T, CaughtError<C>>
export function fromThrowable<T, Args extends any[]>(
  fn: (...args: Args) => T,
  errorsToCatch?: ErrorConstructors,
): (...args: Args) => Result<T, Error>
export function fromThrowable<T, Args extends any[]>(
  fn: (...args: Args) => T,
  errorsToCatch?: ErrorConstructors,
): (...args: Args) => Result<T, any> {
  return (...args: Args) => catchErrorSync(() => fn(...args), errorsToCatch) as any
}

/**
 * Converts an async function into one that resolves to a `Result` instead of rejecting.
 * Synchronous throws are caught too.
 *
 * @param fn - The async function to wrap.
 * @param errorsToCatch - Optional array of `Error` constructors; other errors reject the returned Promise.
 * @returns A function with the same parameters that resolves to a `Result`.
 */
export function fromAsyncThrowable<T, Args extends any[] = any[]>(
  fn: (...args: Args) => T | Promise<T>,
): (...args: Args) => ResultPromise<T, Error>
export function fromAsyncThrowable<T, Args extends any[], const C extends ErrorConstructors>(
  fn: (...args: Args) => T | Promise<T>,
  errorsToCatch: C,
): (...args: Args) => ResultPromise<T, CaughtError<C>>
export function fromAsyncThrowable<T, Args extends any[]>(
  fn: (...args: Args) => T | Promise<T>,
  errorsToCatch?: ErrorConstructors,
): (...args: Args) => ResultPromise<T, Error>
export function fromAsyncThrowable<T, Args extends any[]>(
  fn: (...args: Args) => T | Promise<T>,
  errorsToCatch?: ErrorConstructors,
): (...args: Args) => ResultPromise<T, any> {
  return (...args: Args) => catchError(() => fn(...args), errorsToCatch)
}

/**
 * Wraps a Promise or a function that returns a value or Promise into a Result.
 * Alias for catchError, providing a more descriptive name for certain contexts.
 * @param promiseOrFn The promise or function to wrap.
 * @param errorsToCatch Optional array of Error classes to catch.
 */
export function fromPromise<T>(promise: Promise<T>): ResultPromise<T, Error>
export function fromPromise<T, const C extends ErrorConstructors>(
  promise: Promise<T>,
  errorsToCatch: C,
): ResultPromise<T, CaughtError<C>>
export function fromPromise<T>(fn: () => T | Promise<T>): ResultPromise<T, Error>
export function fromPromise<T, const C extends ErrorConstructors>(
  fn: () => T | Promise<T>,
  errorsToCatch: C,
): ResultPromise<T, CaughtError<C>>
export function fromPromise<T>(
  promiseOrFn: Promise<T> | (() => T | Promise<T>),
  errorsToCatch?: ErrorConstructors,
): ResultPromise<T, Error>
/**
 * Wraps an asynchronous operation or a function call and produces a Result representing success or caught error.
 *
 * @param promiseOrFn - A Promise or a function that returns a value or a Promise; its resolved value becomes the Result's `ok`.
 * @param errorsToCatch - Optional array of `Error` constructors; thrown or rejected errors that match these constructors are converted to the Result's `err` type.
 * @returns A Result whose `ok` is the operation's resolved value, with the caught error inferred from the optional filters.
 */
export function fromPromise<T>(
  promiseOrFn: Promise<T> | (() => T | Promise<T>),
  errorsToCatch?: ErrorConstructors,
): ResultPromise<T, any> {
  return catchError(promiseOrFn as any, errorsToCatch)
}
