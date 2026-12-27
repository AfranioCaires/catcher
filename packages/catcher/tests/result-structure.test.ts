import { describe, expect, it } from 'vitest'

import { err, makeResult, ok } from '../src/index'

const failure = new Error('fail')

describe('Result structure', () => {
  it('shares methods between results', () => {
    expect(ok(1).unwrap).toBe(ok(2).unwrap)
    expect(err(1).unwrap).toBe(err(2).unwrap)
  })

  it.each([
    ['ok', ok(1), [undefined, 1]],
    ['err', err(failure), [failure, undefined]],
    ['err(undefined)', err(undefined), [undefined, undefined]],
  ])('%s is a two-item array', (_, result, items) => {
    expect(Array.isArray(result)).toBe(true)
    expect(result).toHaveLength(2)
    expect([...result]).toEqual(items)
    expect(Object.keys(result)).toEqual(['0', '1'])
    const { error, data } = result
    expect([error, data]).toEqual(items)
  })

  it('skips flatMap on failures', () => {
    const result = err(failure)
    expect(result.flatMap(() => ok(1))).toBe(result)
  })

  it('returns plain arrays from inherited array methods', () => {
    const copy = ok(1).slice()
    expect(copy).toEqual([undefined, 1])
    expect(copy).not.toHaveProperty('unwrap')
  })

  it('works through a Proxy, as used by reactive state libraries', () => {
    const proxy = new Proxy(ok(1), {})
    expect(proxy.isOk()).toBe(true)
    expect(proxy.map((value) => value + 1).unwrap()).toBe(2)
  })

  it('keeps the deprecated makeResult helper working', () => {
    expect(makeResult(undefined, 1).unwrap()).toBe(1)
    expect(makeResult(failure).unwrapErr()).toBe(failure)
    expect(makeResult(undefined, undefined, 'err').isErr()).toBe(true)
  })
})
