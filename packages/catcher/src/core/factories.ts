import { Result, ResultFailure, ResultMethods, ResultSuccess } from './types'

/**
 * `Array` typed as a fixed `[error, data]` pair. Its own methods are hidden from the type because
 * `map` and `flatMap` have a different meaning on a Result.
 */
const Pair = Array as unknown as new (error: unknown, data: unknown) => { 0: unknown; 1: unknown }

/** Behavior shared by both states. Results are real arrays, so they destructure as tuples. */
abstract class BaseResult extends Pair {
  /** Array methods such as `slice` and `filter` return plain arrays, not Results. */
  static get [Symbol.species]() {
    return Array
  }

  get error() {
    return this[0]
  }

  get data() {
    return this[1]
  }
}

class Ok<T> extends BaseResult implements ResultMethods<T, never> {
  declare 1: T

  isOk(): this is ResultSuccess<T, never> {
    return true
  }
  isErr(): this is ResultFailure<T, never> {
    return false
  }
  unwrap(): T {
    return this[1]
  }
  unwrapErr(): never {
    throw this[1]
  }
  getOrElse(): T {
    return this[1]
  }
  getOrElseWith(): T {
    return this[1]
  }
  match<A>(handlers: { ok: (data: T) => A }): A {
    return handlers.ok(this[1])
  }
  map<U>(fn: (data: T) => U): Result<U, never> {
    return ok(fn(this[1]))
  }
  mapErr(): any {
    return this
  }
  andThen<U, F>(fn: (data: T) => Result<U, F>): Result<U, F> {
    return fn(this[1])
  }
  flatMap<U, F>(fn: (data: T) => Result<U, F>): Result<U, F> {
    return this.andThen(fn)
  }
  orElse(): any {
    return this
  }
  tap(fn: (data: T) => void): any {
    fn(this[1])
    return this
  }
  tapErr(): any {
    return this
  }
  toPromise(): Promise<T> {
    return Promise.resolve(this[1])
  }
}

class Err<E> extends BaseResult implements ResultMethods<never, E> {
  declare 0: E

  isOk(): this is ResultSuccess<never, E> {
    return false
  }
  isErr(): this is ResultFailure<never, E> {
    return true
  }
  unwrap(): never {
    throw this[0]
  }
  unwrapErr(): E {
    return this[0]
  }
  getOrElse<D>(defaultValue: D): D {
    return defaultValue
  }
  getOrElseWith<D>(fn: (error: E) => D): D {
    return fn(this[0])
  }
  match<B>(handlers: { err: (error: E) => B }): B {
    return handlers.err(this[0])
  }
  map(): any {
    return this
  }
  mapErr<F>(fn: (error: E) => F): Result<never, F> {
    return err(fn(this[0]))
  }
  andThen(): any {
    return this
  }
  flatMap(): any {
    return this
  }
  orElse<U, F>(fn: (error: E) => Result<U, F>): Result<U, F> {
    return fn(this[0])
  }
  tap(): any {
    return this
  }
  tapErr(fn: (error: E) => void): any {
    fn(this[0])
    return this
  }
  toPromise(): Promise<never> {
    return Promise.reject(this[0])
  }
}

/**
 * Creates a successful Result that contains the provided value.
 *
 * @param data - The success value to store in the Result.
 * @returns A Result representing success that contains `data`.
 */
export function ok<T>(data: T): Result<T, never> {
  return new Ok<T>(undefined, data) as unknown as Result<T, never>
}

/**
 * Create a failed Result that encapsulates the provided error.
 *
 * @param error - The failure value to store in the Result
 * @returns A `Result` in the error state containing `error`
 */
export function err<E>(error: E): Result<never, E> {
  return new Err<E>(error, undefined) as unknown as Result<never, E>
}

/**
 * Creates a Result from its parts. Any status other than `'err'` with no error is a success.
 * @deprecated Internal helper kept for compatibility. Use `ok` or `err`.
 */
export function makeResult<T, E>(error: E | undefined, data?: T, status?: unknown): Result<T, E> {
  return status === 'err' || error !== undefined ? err(error as E) : ok(data as T)
}
