import { describe, expect, it } from 'vitest'

import {
  catchError,
  catchErrorAll,
  catchErrorWithTimeout,
  err,
  fromAsyncThrowable,
  fromPromise,
  ok,
  ResultPromise,
  TimeoutError,
} from '../src/index'

const wait = (ms = 1) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const failure = new Error('failed')
const failing = () => catchError<number>(Promise.reject(failure))

describe('ResultPromise', () => {
  it('chains async steps in order, waiting for each one', async () => {
    const events: string[] = []
    const log = (name: string) => async () => {
      await wait()
      events.push(name)
    }

    const result = await catchError(async () => 1)
      .tap(log('first'))
      .map(async (value) => {
        await wait()
        return value + 1
      })
      .andThen((value) => catchError(async () => `value ${value}`))
      .tap(log('second'))
      .tapErr(log('never'))

    expect(result.unwrap()).toBe('value 2')
    expect(events).toEqual(['first', 'second'])
  })

  it('skips success steps after a failure and keeps the error', async () => {
    let calls = 0
    const count = () => calls++
    const result = await failing()
      .map(count)
      .tap(count)
      .andThen(() => ok(count()))
      .flatMap(() => ok(count()))
    expect(result.unwrapErr()).toBe(failure)
    expect(calls).toBe(0)
  })

  it('transforms, observes and recovers from errors', async () => {
    let seen: unknown
    const result = await failing()
      .tapErr(async (error) => {
        await wait()
        seen = error
      })
      .mapErr(async (error) => `${error.message}!`)
      .orElse(async (message) => ok(message.length))

    expect(seen).toBe(failure)
    expect(result.unwrap()).toBe(7)
    expect((await catchError(() => 1).orElse(() => err('unused'))).unwrap()).toBe(1)
    expect((await catchError(() => 1).mapErr(() => 'unused')).unwrap()).toBe(1)
  })

  it('resolves to plain values', async () => {
    const handlers = {
      ok: async (value: number) => value * 2,
      err: (error: Error) => error.message,
    }
    expect(await catchError(() => 4).match(handlers)).toBe(8)
    expect(await failing().match(handlers)).toBe('failed')
    expect(await failing().getOrElse(0)).toBe(0)
    expect(await failing().getOrElseWith(async (error) => error.message)).toBe('failed')
    expect(await catchError(() => 1).unwrap()).toBe(1)
    await expect(failing().unwrap()).rejects.toBe(failure)
  })

  it('rejects when a callback throws, unless the step returns a Result', async () => {
    const broken = async () => {
      throw failure
    }
    await expect(catchError(() => 1).map(broken)).rejects.toBe(failure)
    await expect(catchError(() => 1).tap(broken)).rejects.toBe(failure)
    await expect(failing().tapErr(broken)).rejects.toBe(failure)

    const result = await catchError(() => 1).andThen(() => catchError(broken))
    expect(result.unwrapErr()).toBe(failure)
  })

  it('works as a regular Promise', async () => {
    const promise = catchError(() => 1)
    expect(promise).toBeInstanceOf(Promise)
    expect(promise.then((result) => result)).not.toBeInstanceOf(ResultPromise)
    expect(await promise.finally(() => {})).toEqual(ok(1))

    const [error, data] = await promise
    expect([error, data]).toEqual([undefined, 1])

    await expect(catchError(Promise.reject(failure), [TypeError])).rejects.toBe(failure)
    const [nested] = await catchErrorAll([catchError(() => 1)])
    expect(nested.unwrap().unwrap()).toBe(1)
  })

  it('is returned by every async catcher', async () => {
    expect(await fromPromise(Promise.resolve(1)).getOrElse(0)).toBe(1)
    expect(await fromAsyncThrowable(async (id: number) => id)(3).getOrElse(0)).toBe(3)
    expect(
      await catchErrorWithTimeout(() => wait(50), 5).match({
        ok: () => false,
        err: (error) => error instanceof TimeoutError,
      }),
    ).toBe(true)
  })

  it('adds the methods to an existing Result or Promise', async () => {
    const load = async () => ok(1)
    expect(await ResultPromise.from(load()).getOrElse(0)).toBe(1)
    expect(await ResultPromise.from(err('no')).getOrElse(0)).toBe(0)
  })
})
