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

/** Options that apply to the whole batch. */
export interface CatchErrorAllOptions {
  /**
   * How many operations may run at the same time. Unlimited by default.
   * A Promise that has already started runs outside the limit: pass functions to control the start.
   * An operation that times out frees its place, so it should stop when its `AbortSignal` is aborted.
   */
  concurrency?: number
}

/** Detects a Promise whose work is already in progress. Lazy ORM queries have their own tag. */
function isStarted(input: any): boolean {
  const operation = Array.isArray(input) ? input[0] : (input?.promise ?? input)
  return Object.prototype.toString.call(operation) === '[object Promise]'
}

async function runInput(input: CatchErrorAllInput<any>): Promise<Result<any, any>> {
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
}

/**
 * Runs multiple asynchronous operations concurrently and returns their Results.
 * Supports various input formats: raw Promises, tuples with options, or configuration objects.
 * @param inputs Array of Promises or configured inputs.
 * @param options Batch options, such as `concurrency`.
 */
export function catchErrorAll<const T extends readonly CatchErrorAllInput<any>[]>(
  inputs: T,
  options?: CatchErrorAllOptions,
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
 * With `concurrency`, waiting functions start as others finish, in order, and their timeouts count from their own start. If an error outside `errorsToCatch` rejects the batch, waiting functions are not started.
 *
 * @param inputs - Array of inputs to execute and capture; each element follows one of the supported input shapes described above.
 * @param options - `concurrency` limits how many operations run at the same time.
 * @returns A tuple whose elements correspond to `inputs`; each element is a `Result` containing the input's fulfilled value or caught value.
 */
export async function catchErrorAll(
  inputs: readonly CatchErrorAllInput<any>[],
  { concurrency = Infinity }: CatchErrorAllOptions = {},
): Promise<any> {
  if (concurrency !== Infinity && !(Number.isInteger(concurrency) && concurrency > 0)) {
    throw new RangeError('concurrency must be a positive integer or Infinity')
  }

  const results = Array.from<unknown>({ length: inputs.length })
  const waiting: number[] = []
  const running: Promise<void>[] = []
  let next = 0

  const run = async (index: number) => {
    try {
      results[index] = await runInput(inputs[index])
    } catch (error: unknown) {
      next = waiting.length
      throw error
    }
  }

  const runWaiting = async () => {
    while (next < waiting.length) await run(waiting[next++]!)
  }

  // Started Promises are observed right away, or a rejection while waiting would be unhandled.
  inputs.forEach((input, index) => {
    if (isStarted(input)) running.push(run(index))
    else waiting.push(index)
  })

  const workers = Math.min(concurrency, waiting.length)
  for (let worker = 0; worker < workers; worker++) running.push(runWaiting())

  await Promise.all(running)
  return results
}
