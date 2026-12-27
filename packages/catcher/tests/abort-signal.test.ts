import { describe, expect, it } from 'vitest'

import { catchErrorAll, catchErrorWithTimeout, TimeoutError } from '../src/index'

/** Rejects with an AbortError-like failure when aborted, as some clients do. */
const abortable = (signal: AbortSignal) =>
  new Promise<string>((_, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
  })

describe('catchErrorWithTimeout cancellation', () => {
  it('aborts the operation and still reports the timeout', async () => {
    let received: AbortSignal | undefined
    const result = await catchErrorWithTimeout((signal) => {
      received = signal
      return abortable(signal)
    }, 5)

    expect(received?.aborted).toBe(true)
    expect(result.error).toBeInstanceOf(TimeoutError)
    expect(received?.reason).toBe(result.error)
  })

  it('reports the timeout even when the filter excludes the abort failure', async () => {
    const result = await catchErrorWithTimeout(abortable, 5, [TypeError])
    expect(result.error).toBeInstanceOf(TimeoutError)
  })

  it.each([
    ['success', async () => 'done'],
    ['failure', () => Promise.reject(new Error('fail'))],
  ])('does not abort after a %s', async (_, operation) => {
    let received: AbortSignal | undefined
    await catchErrorWithTimeout((signal) => {
      received = signal
      return operation()
    }, 5)

    await new Promise((resolve) => setTimeout(resolve, 15))
    expect(received?.aborted).toBe(false)
  })
})

describe('catchErrorAll cancellation', () => {
  it('aborts only the input that timed out', async () => {
    const signals: AbortSignal[] = []
    const [slow, fast] = await catchErrorAll([
      {
        promise: (signal) => {
          signals.push(signal)
          return abortable(signal)
        },
        timeoutMs: 5,
      },
      {
        promise: (signal) => {
          signals.push(signal)
          return 'fast'
        },
        timeoutMs: 1000,
      },
    ])

    expect(slow.error).toBeInstanceOf(TimeoutError)
    expect(fast.unwrap()).toBe('fast')
    expect(signals.map((signal) => signal.aborted)).toEqual([true, false])
  })

  it('passes a signal that is never aborted when there is no timeout', async () => {
    const [result] = await catchErrorAll([{ promise: (signal) => signal }])
    expect(result.unwrap()).toBeInstanceOf(AbortSignal)
    expect(result.unwrap().aborted).toBe(false)
  })
})
