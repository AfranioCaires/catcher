import { describe, expect, it } from 'vitest'

import { catchError, catchErrorSync, catchErrorWithTimeout, UnknownError } from '../src/index'

const raise = (value: unknown) => () => {
  throw value
}

describe('UnknownError', () => {
  it.each([null, undefined, 0, '', false])('makes `throw %s` truthy', async (value) => {
    for (const result of [
      catchErrorSync(raise(value)),
      await catchError(raise(value)),
      await catchErrorWithTimeout(raise(value), 50),
    ]) {
      const [error] = result
      expect(error).toBeInstanceOf(UnknownError)
      expect(error?.cause).toBe(value)
    }
  })

  it('keeps Error instances untouched', () => {
    const error = new TypeError('original')
    expect(catchErrorSync(raise(error)).error).toBe(error)
  })

  it.each([
    ['a string', 'boom', 'boom'],
    ['an error-like object', { message: 'denied', code: 403 }, 'denied'],
    ['an object without a message', { code: 1 }, 'Non-Error value thrown: [object Object]'],
    ['a symbol', Symbol('s'), 'Non-Error value thrown: Symbol(s)'],
    ['an object without a prototype', Object.create(null), 'Non-Error value thrown'],
  ])('describes %s', (_, value, message) => {
    expect(catchErrorSync(raise(value)).error).toMatchObject({ name: 'UnknownError', message })
  })
})

describe('filters with non-Error values', () => {
  it.each([[Error], [UnknownError]])('are caught by %s', (constructor) => {
    expect(catchErrorSync(raise('boom'), [constructor]).error?.cause).toBe('boom')
  })

  it('re-throws the original value when it is not selected', async () => {
    await expect(catchError(raise('boom'), [TypeError])).rejects.toBe('boom')
  })
})
