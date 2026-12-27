import { catchError, catchErrorWithTimeout } from '../core/catchers'
import { ok } from '../core/factories'
import { ErrorConstructors, Result } from '../core/types'
import { BatchHandler, InferBatchError, InferFallback } from './types'

type AsyncOperation<T> = Promise<T> | (() => T | Promise<T>)

/** Allowed input types for batch catchErrorAll operations. */
export type CatchErrorAllInput<T> =
  | Promise<T>
  | (() => T | Promise<T>)
  | readonly [AsyncOperation<T>]
  | readonly [AsyncOperation<T>, ErrorConstructors]
  | readonly [AsyncOperation<T>, ErrorConstructors, BatchHandler<T | Promise<T | void>>]
  | {
      promise: Promise<T> | ((signal: AbortSignal) => T | Promise<T>)
      timeoutMs?: number
      errorsToCatch?: ErrorConstructors
      handler?: BatchHandler<T | Promise<T | void>>
    }

type InferOperation<T> =
  T extends Promise<infer R>
    ? Awaited<R>
    : T extends (...args: any[]) => infer R
      ? Awaited<R>
      : never

type InferInput<T> = T extends readonly [infer Operation, ...unknown[]]
  ? InferOperation<Operation>
  : T extends { promise: infer Operation }
    ? InferOperation<Operation>
    : InferOperation<T>

/** Detects any awaitable, including lazy ORM queries that are not native Promises. */
function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as { then?: unknown } | null | undefined)?.then === 'function'
}

/**
 * Runs multiple asynchronous operations concurrently and returns their Results.
 * Supports various input formats: raw Promises, tuples with options, or configuration objects.
 * @param inputs Array of Promises or configured inputs.
 */
export function catchErrorAll<const T extends readonly CatchErrorAllInput<any>[]>(
  inputs: T,
): Promise<{
  -readonly [K in keyof T]: Result<
    InferInput<T[K]> | Awaited<InferFallback<T[K]>>,
    InferBatchError<T[K]>
  >
}>

/**
 * Execute multiple inputs concurrently and capture each outcome as a `Result`.
 *
 * Each input may be a `Promise`, a function that returns a value or `Promise`, a tuple, or a config object.
 * Tuples have the form `[promiseOrFn, errorsToCatch?, handler?]`. Config objects have `{ promise, timeoutMs?, errorsToCatch?, handler? }`.
 * If `timeoutMs` is provided for an input, that input is subject to a timeout and its `AbortSignal` is aborted when the time runs out. If `errorsToCatch` is provided, only instances of those error constructors are caught.
 * If an input's `handler` is provided and returns a non-`undefined` value (directly or through a Promise) when an error occurs, that value is used as a successful result for that input.
 *
 * @param inputs - Array of inputs to execute and capture; each element follows one of the supported input shapes described above.
 * @returns A tuple whose elements correspond to `inputs`; each element is a `Result` containing the input's fulfilled value or caught value.
 */
export function catchErrorAll<const T extends readonly CatchErrorAllInput<any>[]>(inputs: T) {
  return Promise.all(
    inputs.map(async (input) => {
      let promiseOrFn: Promise<any> | (() => any | Promise<any>)
      let timeoutMs: number | undefined
      let errorsToCatch: ErrorConstructors | undefined
      let handler: BatchHandler<any> | undefined

      if (typeof input === 'function' || isThenable(input)) {
        promiseOrFn = input as any
      } else if (Array.isArray(input)) {
        ;[promiseOrFn, errorsToCatch, handler] = input as any
      } else {
        const { promise } = input as { promise: unknown }
        ;({ timeoutMs, errorsToCatch, handler } = input as any)
        // Without a timeout the function still gets a signal, which is never aborted.
        promiseOrFn =
          timeoutMs === undefined && typeof promise === 'function'
            ? () => promise(new AbortController().signal)
            : (promise as any)
      }

      const result = await (timeoutMs !== undefined
        ? catchErrorWithTimeout(promiseOrFn as any, timeoutMs, errorsToCatch)
        : catchError(promiseOrFn as any, errorsToCatch))

      if (result.isErr() && handler) {
        const fallback = await handler(result.error)
        if (fallback !== undefined) return ok(fallback)
      }

      return result
    }),
  ) as any
}
