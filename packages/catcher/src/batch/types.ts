import { TimeoutError } from '../core/catchers'
import { CaughtError, ErrorConstructors } from '../core/types'

/**
 * Handles the error of one batch input. A value other than `undefined` replaces the error.
 * Declared as a method so the parameter can be annotated with the class selected by the filter.
 */
export type BatchHandler<R> = { handle(error: Error): R | void }['handle']

/** Value a handler contributes to a successful Result; `never` when it only has side effects. */
type HandlerValue<H> = H extends (...args: any[]) => infer R ? Exclude<R, void | undefined> : never

/** `TimeoutError` when the configuration sets, or may set, `timeoutMs`. */
type InferTimeoutError<T> = T extends { timeoutMs?: infer Ms }
  ? Extract<Ms, number> extends never
    ? never
    : TimeoutError
  : never

/** Extracts the fallback value from the tuple or configuration form of a batch input. */
export type InferFallback<T> = T extends readonly [unknown, unknown, infer H]
  ? HandlerValue<H>
  : T extends { handler?: infer H }
    ? HandlerValue<H>
    : never

/** Extracts the error type from the tuple or configuration form of a batch input. */
export type InferBatchError<T> = T extends readonly [
  unknown,
  infer C extends ErrorConstructors,
  ...unknown[],
]
  ? CaughtError<C>
  : T extends { errorsToCatch: infer C extends ErrorConstructors }
    ? CaughtError<C> | InferTimeoutError<T>
    : Error
