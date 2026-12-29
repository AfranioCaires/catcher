import { describe, expect, it } from 'vitest'

import { catchAsyncGenerator } from '../src/index'

async function collect(results: AsyncIterable<any>) {
  const values: unknown[] = []
  for await (const result of results) values.push(result.isOk() ? result.data : result.error)
  return values
}

describe('catchAsyncGenerator with an AsyncIterable', () => {
  it('reads a ReadableStream, directly or from a factory', async () => {
    const stream = () =>
      new ReadableStream<number>({
        start(controller) {
          controller.enqueue(1)
          controller.enqueue(2)
          controller.close()
        },
      })

    expect(await collect(catchAsyncGenerator(stream()))).toEqual([1, 2])
    expect(await collect(catchAsyncGenerator(stream))).toEqual([1, 2])
  })

  it('yields a stream failure once, after the values that arrived', async () => {
    const failure = new TypeError('connection lost')
    let pulls = 0
    const stream = new ReadableStream<number>({
      pull(controller) {
        if (pulls++ === 0) controller.enqueue(1)
        else controller.error(failure)
      },
    })

    expect(await collect(catchAsyncGenerator(stream, [TypeError]))).toEqual([1, failure])
  })

  it('cancels the stream when iteration stops early', async () => {
    let cancelled = false
    const stream = new ReadableStream<number>({
      pull: (controller) => controller.enqueue(1),
      cancel: () => {
        cancelled = true
      },
    })

    for await (const result of catchAsyncGenerator(stream)) {
      expect(result.unwrap()).toBe(1)
      break
    }
    expect(cancelled).toBe(true)
    expect(stream.locked).toBe(false)
  })

  it('yields an error when the stream is already in use', async () => {
    const stream = new ReadableStream()
    stream.getReader()

    const [error] = await collect(catchAsyncGenerator(stream))
    expect(error).toBeInstanceOf(TypeError)
  })

  it('supports iterators that cannot be closed', async () => {
    const source: AsyncIterable<number> = {
      [Symbol.asyncIterator]: () => ({ next: async () => ({ done: false, value: 7 }) }),
    }

    for await (const result of catchAsyncGenerator(source)) {
      expect(result.unwrap()).toBe(7)
      break
    }
  })

  it('does not close an iterator that already failed', async () => {
    let closed = false
    const source: AsyncIterable<number> = {
      [Symbol.asyncIterator]: () => ({
        next: () => Promise.reject(new Error('broken')),
        return: async () => {
          closed = true
          return { done: true, value: undefined }
        },
      }),
    }

    expect(await collect(catchAsyncGenerator(source))).toEqual([new Error('broken')])
    expect(closed).toBe(false)
  })
})
