import { afterEach, describe, expect, it, vi } from 'vitest'

import * as catcher from '../src/index'

const { catchErrorAll, catchErrorWithTimeout } = catcher

/** Mimics lazy query objects: awaitable, but not a native Promise. */
function lazyQuery<T>(run: () => Promise<T>): Promise<T> {
  // eslint-disable-next-line unicorn/no-thenable
  return { then: (...args: any[]) => run().then(...args) } as unknown as Promise<T>
}

describe('catchErrorAll with non-native thenables', () => {
  it('runs a bare thenable and returns its value', async () => {
    const run = vi.fn(async () => 'row')
    const [result] = await catchErrorAll([lazyQuery(run)])

    expect(run).toHaveBeenCalledTimes(1)
    expect(result.unwrap()).toBe('row')
  })

  it('captures a rejection from a bare thenable', async () => {
    const error = new Error('db down')
    const [result] = await catchErrorAll([lazyQuery(() => Promise.reject(error))])

    expect(result.isErr()).toBe(true)
    expect(result.error).toBe(error)
  })
})

describe('catchErrorAll with async handlers', () => {
  const fail = () => Promise.reject(new Error('fail'))

  it('awaits the fallback value', async () => {
    const [result] = await catchErrorAll([{ promise: fail, handler: async () => 'fallback' }])
    expect(result.data).toBe('fallback')
  })

  it('keeps the original error when the handler resolves to undefined', async () => {
    const [result] = await catchErrorAll([{ promise: fail, handler: async () => {} }])
    expect(result.isErr()).toBe(true)
  })
})

describe('catchErrorWithTimeout limits', () => {
  afterEach(() => vi.useRealTimers())

  it.each([Infinity, 2 ** 31])('does not expire early with a timeout of %s', async (timeoutMs) => {
    const slow = new Promise((resolve) => setTimeout(() => resolve('done'), 30))
    const result = await catchErrorWithTimeout(slow, timeoutMs)
    expect(result.data).toBe('done')
  })

  it('still schedules the largest delay supported by timers', async () => {
    vi.useFakeTimers()
    const pending = catchErrorWithTimeout(new Promise(() => {}), 2 ** 31 - 1)
    await vi.advanceTimersByTimeAsync(2 ** 31 - 1)
    expect((await pending).isErr()).toBe(true)
  })

  it('returns an identifiable TimeoutError', async () => {
    const result = await catchErrorWithTimeout(new Promise(() => {}), 5)
    expect(result.error).toBeInstanceOf(catcher.TimeoutError)
    expect(result.error?.name).toBe('TimeoutError')
    expect(result.error?.message).toBe('Operation timed out after 5ms')
  })
})
