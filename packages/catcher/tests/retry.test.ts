import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CancelledError, catchErrorWithTimeout, retry, TimeoutError } from '../src/index'

describe('retry', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(1)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  /** Fails the given number of times and records when each attempt started. */
  function flaky(failures: number, error: unknown = new Error('busy')) {
    const start = Date.now()
    const times: number[] = []
    const run = async ({ attempt }: { attempt: number }) => {
      times.push(Date.now() - start)
      if (attempt <= failures) throw error
      return attempt
    }
    return { run, times }
  }

  it('returns the first success, doubling the wait', async () => {
    const { run, times } = flaky(3)
    const promise = retry(run, { attempts: 5, delayMs: 100 })
    await vi.runAllTimersAsync()
    expect((await promise).unwrap()).toBe(4)
    expect(times).toEqual([0, 100, 300, 700])
  })

  it('makes 3 attempts by default and returns the last error', async () => {
    const { run, times } = flaky(9)
    const promise = retry(run)
    await vi.runAllTimersAsync()
    expect((await promise).unwrapErr().message).toBe('busy')
    expect(times).toEqual([0, 200, 600])
  })

  it('varies the wait between half and all of it, up to 30 seconds', async () => {
    vi.mocked(Math.random).mockReturnValue(0)
    const { run, times } = flaky(3)
    const promise = retry(run, { attempts: 4, delayMs: 20_000 })
    await vi.runAllTimersAsync()
    await promise
    expect(times).toEqual([0, 10_000, 25_000, 40_000])
  })

  it('uses the exact wait of a function', async () => {
    const { run, times } = flaky(2)
    const promise = retry(run, { delayMs: (error, attempt) => error.message.length * attempt })
    await vi.runAllTimersAsync()
    await promise
    expect(times).toEqual([0, 4, 12])
  })

  it('stops when shouldRetry returns false', async () => {
    const { run, times } = flaky(9)
    const promise = retry(run, { shouldRetry: (_, attempt) => attempt < 2 })
    await vi.runAllTimersAsync()
    expect((await promise).isErr()).toBe(true)
    expect(times).toHaveLength(2)
  })

  it('retries only the selected errors', async () => {
    const failure = new Error('bug')
    const { run, times } = flaky(9, failure)
    await expect(retry(run, { errorsToCatch: [TypeError] })).rejects.toBe(failure)
    expect(times).toHaveLength(1)
  })

  it('stops waiting when the signal is aborted', async () => {
    const controller = new AbortController()
    const { run, times } = flaky(9)
    const promise = retry(run, { delayMs: 10_000, signal: controller.signal })
    await vi.advanceTimersByTimeAsync(50)
    controller.abort('left the page')

    const error = (await promise).unwrapErr()
    expect(error).toBeInstanceOf(CancelledError)
    expect(error.cause).toBe('left the page')
    expect(times).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('returns CancelledError when cancelling makes the attempt fail', async () => {
    const controller = new AbortController()
    const promise = retry(
      ({ signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')))
        }),
      { errorsToCatch: [TypeError], signal: controller.signal },
    )
    controller.abort()
    expect((await promise).unwrapErr()).toBeInstanceOf(CancelledError)
  })

  it('does not start when already cancelled, nor wait when cancelled by a callback', async () => {
    const { run, times } = flaky(9)
    const cancelled = await retry(run, { signal: AbortSignal.abort() })
    expect(cancelled.unwrapErr()).toBeInstanceOf(CancelledError)
    expect(times).toHaveLength(0)

    const controller = new AbortController()
    const shouldRetry = () => {
      controller.abort()
      return true
    }
    const result = await retry(run, { signal: controller.signal, shouldRetry })
    expect(result.unwrapErr()).toBeInstanceOf(CancelledError)
    expect(times).toHaveLength(1)
  })

  it('keeps a success that arrives after cancelling', async () => {
    const controller = new AbortController()
    const promise = retry(async () => 'charged', { signal: controller.signal })
    controller.abort()
    expect((await promise).unwrap()).toBe('charged')
  })

  it('retries an attempt that timed out', async () => {
    const promise = retry(
      ({ attempt }) =>
        catchErrorWithTimeout(
          () => new Promise((resolve) => setTimeout(resolve, attempt === 1 ? 900 : 10, attempt)),
          100,
        ).unwrap(),
      { errorsToCatch: [TimeoutError] },
    )
    await vi.runAllTimersAsync()
    expect((await promise).unwrap()).toBe(2)
  })

  it.each([0, -1, 1.5, Number.NaN])('rejects invalid attempts: %s', async (attempts) => {
    const { run, times } = flaky(0)
    await expect(retry(run, { attempts })).rejects.toThrow(RangeError)
    expect(times).toHaveLength(0)
  })
})
