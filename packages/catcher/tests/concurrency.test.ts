import { describe, expect, it } from 'vitest'

import { catchErrorAll, TimeoutError } from '../src/index'

function delay<T>(ms: number, value?: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value as T), ms))
}

describe('catchErrorAll concurrency', () => {
  function track(count: number) {
    const state = { active: 0, max: 0, started: [] as number[] }
    const tasks = Array.from({ length: count }, (_, id) => async () => {
      state.started.push(id)
      state.max = Math.max(state.max, ++state.active)
      await delay(id % 2 ? 1 : 4)
      state.active--
      if (id === 2) throw new Error('two')
      return id
    })
    return { state, tasks }
  }

  it('limits running operations and keeps the order of starts and results', async () => {
    const { state, tasks } = track(8)
    const results = await catchErrorAll(tasks, { concurrency: 3 })

    expect(state.max).toBe(3)
    expect(state.started).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(results.map((result) => result.getOrElse(-1))).toEqual([0, 1, -1, 3, 4, 5, 6, 7])
  })

  it('starts everything at once by default', async () => {
    const { state, tasks } = track(8)
    await catchErrorAll(tasks)
    expect(state.max).toBe(8)
    expect(await catchErrorAll([], { concurrency: 2 })).toEqual([])
  })

  it('observes started Promises right away, outside the limit', async () => {
    // Vitest fails the run if one of these rejections is left unhandled.
    const [slow, bare, tuple, configured] = await catchErrorAll(
      [
        () => delay(20, 'slow'),
        Promise.reject(new Error('bare')),
        [Promise.reject(new Error('tuple'))],
        { promise: Promise.reject(new Error('configured')) },
      ],
      { concurrency: 1 },
    )

    expect(slow.unwrap()).toBe('slow')
    expect([bare, tuple, configured].map((result) => result.unwrapErr().message)).toEqual([
      'bare',
      'tuple',
      'configured',
    ])
  })

  it('applies the limit to lazy queries that are not Promises', async () => {
    const events: string[] = []
    const query = (name: string) =>
      ({
        // oxlint-disable-next-line unicorn/no-thenable
        then: (resolve: (value: string) => void) => {
          events.push(`start ${name}`)
          setTimeout(() => {
            events.push(`end ${name}`)
            resolve(name)
          }, 1)
        },
      }) as unknown as Promise<string>

    await catchErrorAll([query('a'), query('b')], { concurrency: 1 })
    expect(events).toEqual(['start a', 'end a', 'start b', 'end b'])
  })

  it('counts each timeout from the start of its operation', async () => {
    const task = { promise: () => delay(30, 'done'), timeoutMs: 200 }
    const results = await catchErrorAll(
      [task, task, { promise: () => delay(500), timeoutMs: 5 }, ...Array(6).fill(task)],
      { concurrency: 1 },
    )

    expect(results.filter((result) => result.isOk())).toHaveLength(8)
    expect(results[2].unwrapErr()).toBeInstanceOf(TimeoutError)
  })

  it('does not start waiting operations after an error outside the filters', async () => {
    const started: string[] = []
    const failure = new Error('unexpected')

    await expect(
      catchErrorAll(
        [
          [() => Promise.reject(failure), [TypeError]],
          () => delay(5, started.push('running')),
          () => started.push('waiting'),
        ],
        { concurrency: 2 },
      ),
    ).rejects.toBe(failure)

    await delay(15)
    expect(started).toEqual(['running'])
  })

  it.each([0, -1, 1.5, Number.NaN])('rejects an invalid limit: %s', async (concurrency) => {
    let started = false
    const batch = catchErrorAll([() => (started = true)], { concurrency })
    await expect(batch).rejects.toThrow(RangeError)
    expect(started).toBe(false)
  })
})
