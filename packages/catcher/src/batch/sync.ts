import { catchErrorSync } from '../core/catchers'
import { ok } from '../core/factories'
import { CaughtError, ErrorConstructors, Result } from '../core/types'

/** Allowed input types for batch catchErrorAllSync operations. */
export type CatchErrorAllSyncInput<T> =
  | (() => T)
  | readonly [() => T]
  | readonly [() => T, ErrorConstructors]
  | readonly [() => T, ErrorConstructors, (error: unknown) => T | void]
  | {
      fn: () => T
      errorsToCatch?: ErrorConstructors
      handler?: (error: unknown) => T | void
    }

type InferInputSync<T> = T extends () => infer R
  ? R
  : T extends readonly [infer Fn, ...unknown[]]
    ? Fn extends () => infer R
      ? R
      : never
    : T extends { fn: () => infer R }
      ? R
      : never

type InferInputSyncError<T> = T extends readonly [
  unknown,
  infer C extends ErrorConstructors,
  ...unknown[],
]
  ? CaughtError<C>
  : T extends { errorsToCatch: infer C extends ErrorConstructors }
    ? CaughtError<C>
    : unknown

/**
 * Runs multiple synchronous operations and returns their Results.
 * @param inputs Array of functions or configured inputs.
 */
export function catchErrorAllSync<const T extends readonly CatchErrorAllSyncInput<any>[]>(
  inputs: T,
): {
  -readonly [K in keyof T]: Result<InferInputSync<T[K]>, InferInputSyncError<T[K]>>
}

/**
 * Execute multiple synchronous callables (or callable descriptors) and collect their results.
 *
 * For each entry in `inputs` the callable is invoked and its outcome is returned as a `Result`:
 * - On success the `Result` contains the callable's return value.
 * - On thrown `Error` the `Result` contains that error; if a handler is provided and returns a value other than `undefined`,
 *   that value is used as a successful fallback instead of the error.
 *
 * @param inputs - An array/tuple of callable inputs. Each element may be provided as:
 *   - a function `() => R`,
 *   - a tuple `[() => R, errorsToCatch? , handler?]` where `errorsToCatch` is an array of `Error` constructors to catch and `handler` is `(error) => R | void`,
 *   - or an object `{ fn: () => R, errorsToCatch?: ErrorConstructor[], handler?: (error) => R | void }`.
 * @returns A tuple with the same shape as `inputs`, preserving each callable's value and inferred filtered error type.
 */
export function catchErrorAllSync<const T extends readonly CatchErrorAllSyncInput<any>[]>(
  inputs: T,
) {
  return inputs.map((input) => {
    let fn: () => any
    let errorsToCatch: ErrorConstructors | undefined
    let handler: ((error: unknown) => any | void) | undefined

    if (typeof input === 'function') {
      fn = input
    } else if (Array.isArray(input)) {
      ;[fn, errorsToCatch, handler] = input as any
    } else {
      ;({ fn, errorsToCatch, handler } = input as any)
    }

    const result = catchErrorSync(fn, errorsToCatch)

    if (result.isErr() && handler) {
      const fallback = handler(result.error)
      if (fallback !== undefined) return ok(fallback)
    }

    return result
  }) as any
}
