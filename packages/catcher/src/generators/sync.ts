import { shouldCatchError } from '../core/error-filter'
import { err, ok } from '../core/factories'
import { CaughtError, ErrorConstructors, Result } from '../core/types'

/** A synchronous generator or a factory that creates one. */
export type GeneratorSource<Y, R, N> = Generator<Y, R, N> | (() => Generator<Y, R, N>)

function captureGeneratorError(error: unknown, errorsToCatch?: ErrorConstructors) {
  if (!shouldCatchError(error, errorsToCatch)) throw error
  return err(error)
}

/**
 * Lazily wraps each yielded value in `ok`, yields one `err` for a caught failure,
 * and preserves a successful final return value.
 */
export function catchGenerator<Y, R, N>(
  source: GeneratorSource<Y, R, N>,
): Generator<Result<Y, unknown>, Result<R, unknown> | undefined, N>
export function catchGenerator<Y, R, N, const C extends ErrorConstructors>(
  source: GeneratorSource<Y, R, N>,
  errorsToCatch: C,
): Generator<Result<Y, CaughtError<C>>, Result<R, CaughtError<C>> | undefined, N>
export function catchGenerator<Y, R, N>(
  source: GeneratorSource<Y, R, N>,
  errorsToCatch?: ErrorConstructors,
): Generator<Result<Y, unknown>, Result<R, unknown> | undefined, N>
export function* catchGenerator<Y, R, N>(
  source: GeneratorSource<Y, R, N>,
  errorsToCatch?: ErrorConstructors,
): Generator<Result<Y, any>, Result<R, any> | undefined, N> {
  let generator: Generator<Y, R, N>

  try {
    generator = typeof source === 'function' ? source() : source
  } catch (error: unknown) {
    yield captureGeneratorError(error, errorsToCatch)
    return undefined
  }

  let completed = false

  try {
    let nextValue: N | undefined

    while (true) {
      let step: IteratorResult<Y, R>

      try {
        step = generator.next(nextValue as N)
      } catch (error: unknown) {
        yield captureGeneratorError(error, errorsToCatch)
        return undefined
      }

      if (step.done) {
        completed = true
        return ok(step.value)
      }

      nextValue = yield ok(step.value)
    }
  } finally {
    if (!completed) generator.return(undefined as R)
  }
}
