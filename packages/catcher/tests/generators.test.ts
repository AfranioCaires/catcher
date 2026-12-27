import { describe, expect, it } from 'vitest'

import { catchAsyncGenerator, catchError, catchErrorSync, catchGenerator } from '../src/index'

class SelectedError extends Error {}

describe('catchGenerator', () => {
  it('wraps yielded values, forwards input, and preserves the final return', () => {
    function* source(): Generator<number, string, number> {
      const input = yield 1
      yield input
      return 'done'
    }

    const generator = catchGenerator(source())
    const first = generator.next()
    expect(first.done).toBe(false)
    expect(first.value?.unwrap()).toBe(1)

    const second = generator.next(2)
    expect(second.done).toBe(false)
    expect(second.value?.unwrap()).toBe(2)

    const final = generator.next()
    expect(final.done).toBe(true)
    expect(final.value?.unwrap()).toBe('done')
  })

  it('yields a selected error once and then completes', () => {
    const selected = new SelectedError('selected')

    function* source() {
      yield 'before'
      throw selected
    }

    const generator = catchGenerator(() => source(), [SelectedError, TypeError])
    expect(generator.next().value?.unwrap()).toBe('before')

    const failure = generator.next()
    expect(failure.done).toBe(false)
    expect(failure.value?.isErr()).toBe(true)
    expect(failure.value?.error).toBe(selected)

    const final = generator.next()
    expect(final.done).toBe(true)
    expect(final.value).toBeUndefined()
  })

  it('catches a primitive thrown while creating the generator', () => {
    const reason = 'factory failed'
    const factory = (): Generator<never, void, unknown> => {
      throw reason
    }

    const generator = catchGenerator(factory)
    const failure = generator.next()
    expect(failure.done).toBe(false)
    expect(failure.value?.error?.cause).toBe(reason)
    expect(generator.next().done).toBe(true)
  })

  it('re-throws errors outside the selected classes', () => {
    const unexpected = new RangeError('unexpected')

    function* source() {
      yield* []
      throw unexpected
    }

    const generator = catchGenerator(source(), [SelectedError])
    expect(() => generator.next()).toThrow(unexpected)
  })

  it('closes the source when iteration stops early', () => {
    let closed = false

    function* source() {
      try {
        yield 1
        yield 2
      } finally {
        closed = true
      }
    }

    for (const result of catchGenerator(source())) {
      expect(result.unwrap()).toBe(1)
      break
    }

    expect(closed).toBe(true)
  })
})

describe('catchAsyncGenerator', () => {
  it('wraps yielded values, forwards input, and preserves the final return', async () => {
    async function* source(): AsyncGenerator<number, string, number> {
      const input = yield 1
      yield input
      return 'done'
    }

    const generator = catchAsyncGenerator(source())
    const first = await generator.next()
    expect(first.done).toBe(false)
    expect(first.value?.unwrap()).toBe(1)

    const second = await generator.next(2)
    expect(second.done).toBe(false)
    expect(second.value?.unwrap()).toBe(2)

    const final = await generator.next()
    expect(final.done).toBe(true)
    expect(final.value?.unwrap()).toBe('done')
  })

  it('yields a selected rejection once and then completes', async () => {
    const selected = new SelectedError('selected')

    async function* source() {
      yield 'before'
      throw selected
    }

    const generator = catchAsyncGenerator(() => source(), [SelectedError, TypeError])
    expect((await generator.next()).value?.unwrap()).toBe('before')

    const failure = await generator.next()
    expect(failure.done).toBe(false)
    expect(failure.value?.isErr()).toBe(true)
    expect(failure.value?.error).toBe(selected)

    const final = await generator.next()
    expect(final.done).toBe(true)
    expect(final.value).toBeUndefined()
  })

  it('catches a primitive thrown while creating the async generator', async () => {
    const reason = { message: 'factory failed' }
    const factory = (): AsyncGenerator<never, void, unknown> => {
      throw reason
    }

    const generator = catchAsyncGenerator(factory)
    const failure = await generator.next()
    expect(failure.done).toBe(false)
    expect(failure.value?.error?.cause).toBe(reason)
    expect((await generator.next()).done).toBe(true)
  })

  it('re-throws rejections outside the selected classes', async () => {
    const unexpected = new RangeError('unexpected')

    async function* source() {
      yield* []
      throw unexpected
    }

    const generator = catchAsyncGenerator(source(), [SelectedError])
    await expect(generator.next()).rejects.toBe(unexpected)
  })

  it('closes the async source when iteration stops early', async () => {
    let closed = false

    async function* source() {
      try {
        yield 1
        yield 2
      } finally {
        closed = true
      }
    }

    for await (const result of catchAsyncGenerator(source())) {
      expect(result.unwrap()).toBe(1)
      break
    }

    expect(closed).toBe(true)
  })
})

describe('cleanup errors', () => {
  const failure = new SelectedError('cleanup')
  const closeConnection = () => {
    throw failure
  }

  function* source() {
    try {
      yield 1
    } finally {
      closeConnection()
    }
  }

  async function* asyncSource() {
    yield* source()
  }

  it('yields the error when iteration runs to the end', async () => {
    const results = [...catchGenerator(source)]
    expect(results.map((result) => result.error)).toEqual([undefined, failure])

    const errors = []
    for await (const result of catchAsyncGenerator(asyncSource)) errors.push(result.error)
    expect(errors).toEqual([undefined, failure])
  })

  it('throws the error, regardless of filters, when iteration stops early', async () => {
    const stopped = catchErrorSync(() => {
      for (const _ of catchGenerator(source, [TypeError])) break
    })
    expect(stopped.error).toBe(failure)

    const asyncStopped = await catchError(async () => {
      for await (const _ of catchAsyncGenerator(asyncSource, [TypeError])) break
    })
    expect(asyncStopped.error).toBe(failure)
  })

  it('does not replace an error thrown by the loop body', () => {
    const bodyError = new Error('body')
    const result = catchErrorSync(() => {
      for (const _ of catchGenerator(source)) throw bodyError
    })
    expect(result.error).toBe(bodyError)
  })
})
