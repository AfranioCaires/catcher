import { describe, expect, it } from 'vitest'

import { mapStream, StreamError } from '../src/index'

function source(onClose = () => {}, failure?: unknown) {
  return async function* () {
    try {
      yield 1
      yield 2
      yield 3
      if (failure !== undefined) throw failure
    } finally {
      onClose()
    }
  }
}

const failOnTwo = async (item: number) => {
  if (item === 2) throw new RangeError('two')
  return item * 10
}

describe('mapStream', () => {
  it('keeps processing after an item fails', async () => {
    const values: unknown[] = []
    for await (const result of mapStream(source(), failOnTwo)) {
      values.push(result.match({ ok: (value) => value, err: (error) => error.message }))
    }
    expect(values).toEqual([10, 'two', 30])
  })

  it('reads one item at a time and passes its position', async () => {
    const events: string[] = []
    async function* numbers() {
      for (const item of ['a', 'b']) {
        events.push(`read ${item}`)
        yield item
      }
    }

    const mapped = mapStream(numbers, async (item, index) => {
      await Promise.resolve()
      events.push(`map ${item}${index}`)
    })
    expect(events).toEqual([])
    for await (const result of mapped) events.push(result.isOk() ? 'done' : 'failed')
    expect(events).toEqual(['read a', 'map a0', 'done', 'read b', 'map b1', 'done'])
  })

  it('ends with a StreamError when the stream itself fails', async () => {
    const errors: Error[] = []
    let count = 0
    for await (const result of mapStream(source(undefined, 'offline'), failOnTwo, [RangeError])) {
      count++
      if (result.isErr()) errors.push(result.error)
    }

    expect(count).toBe(4)
    expect(errors[0]).toBeInstanceOf(RangeError)
    expect(errors[1]).toBeInstanceOf(StreamError)
    expect(errors[1].message).toBe('offline')
    expect((errors[1].cause as Error).cause).toBe('offline')
  })

  it('closes the stream when iteration stops early', async () => {
    let closed = 0
    for await (const result of mapStream(
      source(() => closed++),
      failOnTwo,
    )) {
      expect(result.unwrap()).toBe(10)
      break
    }
    expect(closed).toBe(1)
  })

  it('throws errors outside the filters and closes the stream', async () => {
    let closed = 0
    const read = async () => {
      for await (const _ of mapStream(
        source(() => closed++),
        failOnTwo,
        [TypeError],
      ));
    }
    await expect(read()).rejects.toThrow('two')
    expect(closed).toBe(1)
  })
})
