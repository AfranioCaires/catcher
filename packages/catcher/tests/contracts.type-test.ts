import { expectTypeOf } from 'vitest'

import {
  catchError,
  catchErrorAll,
  catchErrorAllSync,
  catchAsyncGenerator,
  catchGenerator,
  catchErrorSync,
  fromPromise,
  fromThrowable,
} from '../src/index'

class CustomError extends Error {
  readonly code = 'CUSTOM'
}

async function assertTupleNarrowing() {
  const [error, data] = await catchError(Promise.resolve({ name: 'Ana' }))
  if (error) return expectTypeOf(error).toEqualTypeOf<Error>()
  return expectTypeOf(data).toEqualTypeOf<{ name: string }>()
}

async function assertAsyncContracts() {
  const promiseResult = await catchError(Promise.resolve(1))
  if (promiseResult.isOk()) expectTypeOf(promiseResult.data).toEqualTypeOf<number>()
  else expectTypeOf(promiseResult.error).toEqualTypeOf<Error>()

  const functionResult = await catchError(() => 1)
  if (functionResult.isErr()) expectTypeOf(functionResult.error).toEqualTypeOf<Error>()

  const filteredResult = await catchError(() => 1, [CustomError, TypeError])
  if (filteredResult.isErr()) {
    expectTypeOf(filteredResult.error).toEqualTypeOf<CustomError | TypeError>()
  }

  const emptyFilterResult = await catchError(() => 1, [])
  if (emptyFilterResult.isErr()) expectTypeOf(emptyFilterResult.error).toEqualTypeOf<Error>()

  const promised = await fromPromise(Promise.resolve('value'))
  if (promised.isErr()) expectTypeOf(promised.error).toEqualTypeOf<Error>()

  const [direct, tuple, configured] = await catchErrorAll([
    () => 1,
    [() => 'two'],
    { promise: () => true },
  ])
  if (direct.isOk()) expectTypeOf(direct.data).toEqualTypeOf<number>()
  else expectTypeOf(direct.error).toEqualTypeOf<Error>()
  if (tuple.isOk()) expectTypeOf(tuple.data).toEqualTypeOf<string>()
  if (configured.isOk()) expectTypeOf(configured.data).toEqualTypeOf<boolean>()

  const [filtered] = await catchErrorAll([[() => 1, [CustomError, TypeError]]])
  if (filtered.isErr()) {
    expectTypeOf(filtered.error).toEqualTypeOf<CustomError | TypeError>()
  }
}

function assertSyncContracts() {
  const unfilteredResult = catchErrorSync(() => 1)
  if (unfilteredResult.isErr()) expectTypeOf(unfilteredResult.error).toEqualTypeOf<Error>()

  const filteredResult = catchErrorSync(() => 1, [CustomError])
  if (filteredResult.isErr()) expectTypeOf(filteredResult.error).toEqualTypeOf<CustomError>()

  const safe = fromThrowable((value: number) => value * 2)
  const safeResult = safe(2)
  if (safeResult.isErr()) expectTypeOf(safeResult.error).toEqualTypeOf<Error>()

  const [unfiltered, filtered] = catchErrorAllSync([
    () => 1,
    [() => 'two', [CustomError, TypeError]],
  ])
  if (unfiltered.isOk()) expectTypeOf(unfiltered.data).toEqualTypeOf<number>()
  else expectTypeOf(unfiltered.error).toEqualTypeOf<Error>()
  if (filtered.isErr()) {
    expectTypeOf(filtered.error).toEqualTypeOf<CustomError | TypeError>()
  }
}

function assertGeneratorContracts() {
  function* source(): Generator<number, string, boolean> {
    yield 1
    return 'done'
  }

  const generator = catchGenerator(source(), [CustomError, TypeError])
  const step = generator.next(true)
  if (step.done) {
    if (step.value?.isOk()) expectTypeOf(step.value.data).toEqualTypeOf<string>()
  } else if (step.value.isErr()) {
    expectTypeOf(step.value.error).toEqualTypeOf<CustomError | TypeError>()
  } else {
    expectTypeOf(step.value.data).toEqualTypeOf<number>()
  }

  // @ts-expect-error the source expects boolean values from next()
  generator.next('invalid')

  const unfiltered = catchGenerator(source())
  const unfilteredStep = unfiltered.next()
  if (!unfilteredStep.done && unfilteredStep.value.isErr()) {
    expectTypeOf(unfilteredStep.value.error).toEqualTypeOf<Error>()
  }
}

async function assertAsyncGeneratorContracts() {
  async function* source(): AsyncGenerator<number, string, boolean> {
    yield 1
    return 'done'
  }

  const generator = catchAsyncGenerator(source(), [CustomError, TypeError])
  const step = await generator.next(true)
  if (step.done) {
    if (step.value?.isOk()) expectTypeOf(step.value.data).toEqualTypeOf<string>()
  } else if (step.value.isErr()) {
    expectTypeOf(step.value.error).toEqualTypeOf<CustomError | TypeError>()
  } else {
    expectTypeOf(step.value.data).toEqualTypeOf<number>()
  }

  // @ts-expect-error the source expects boolean values from next()
  await generator.next('invalid')
}

void assertAsyncContracts
void assertSyncContracts
void assertGeneratorContracts
void assertAsyncGeneratorContracts
void assertTupleNarrowing
