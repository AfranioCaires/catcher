import { expectTypeOf } from 'vitest'

import {
  catchError,
  catchErrorAll,
  catchErrorAllSync,
  catchAsyncGenerator,
  catchGenerator,
  catchErrorSync,
  combine,
  combineAll,
  err,
  fromAsyncThrowable,
  ok,
  partition,
  type AsyncResult,
  CancelledError,
  mapStream,
  retry,
  StreamError,
  type Result,
  ResultPromise,
  fromPromise,
  fromThrowable,
  TimeoutError,
  catchErrorWithTimeout,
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

async function assertBatchTimeoutAndHandlerContracts() {
  const user = Promise.resolve({ name: 'Ana' })
  type User = { name: string }

  const timed = await catchErrorWithTimeout(user, 10, [CustomError])
  if (timed.isErr()) expectTypeOf(timed.error).toEqualTypeOf<CustomError | TimeoutError>()

  const [filtered, unfiltered, noTimeout] = await catchErrorAll([
    { promise: user, timeoutMs: 10, errorsToCatch: [CustomError] },
    { promise: user, timeoutMs: 10 },
    { promise: user, errorsToCatch: [CustomError] },
  ])
  if (filtered.isErr()) expectTypeOf(filtered.error).toEqualTypeOf<CustomError | TimeoutError>()
  if (unfiltered.isErr()) expectTypeOf(unfiltered.error).toEqualTypeOf<Error>()
  if (noTimeout.isErr()) expectTypeOf(noTimeout.error).toEqualTypeOf<CustomError>()

  const [sync, async, tuple, log, maybe] = await catchErrorAll([
    { promise: user, handler: () => 42 },
    { promise: user, handler: async () => null },
    [user, [CustomError], () => 'fallback'],
    { promise: user, handler: () => {} },
    { promise: user, handler: (error) => (error.message ? 1 : undefined) },
  ])
  if (sync.isOk()) expectTypeOf(sync.data).toEqualTypeOf<User | number>()
  if (async.isOk()) expectTypeOf(async.data).toEqualTypeOf<User | null>()
  if (tuple.isOk()) expectTypeOf(tuple.data).toEqualTypeOf<User | string>()
  if (log.isOk()) expectTypeOf(log.data).toEqualTypeOf<User>()
  if (maybe.isOk()) expectTypeOf(maybe.data).toEqualTypeOf<User | number>()

  // Handlers can name the class selected by the filter.
  await catchErrorAll([
    [user, [CustomError], (error: CustomError) => error.code],
    { promise: user, errorsToCatch: [CustomError], handler: (error: CustomError) => error.code },
  ])

  // Settings declared with optional fields may or may not have a timeout and a handler.
  const settings: { promise: Promise<User>; timeoutMs?: number; handler?: () => number } = {
    promise: user,
  }
  const [optional] = await catchErrorAll([settings])
  if (optional.isOk()) expectTypeOf(optional.data).toEqualTypeOf<User | number>()

  const [syncBatch, syncTuple] = catchErrorAllSync([
    { fn: () => 1, handler: () => 'fallback' },
    [() => 1, [CustomError], (error: CustomError) => error.code],
  ])
  if (syncBatch.isOk()) expectTypeOf(syncBatch.data).toEqualTypeOf<number | string>()
  if (syncTuple.isOk()) expectTypeOf(syncTuple.data).toEqualTypeOf<number | string>()
}

async function assertAbortSignalContracts() {
  const load = async (signal: AbortSignal) => signal.aborted
  const result = await catchErrorWithTimeout((signal) => {
    expectTypeOf(signal).toEqualTypeOf<AbortSignal>()
    return load(signal)
  }, 10)
  if (result.isOk()) expectTypeOf(result.data).toEqualTypeOf<boolean>()

  const [batched] = await catchErrorAll([
    {
      promise: (signal) => {
        expectTypeOf(signal).toEqualTypeOf<AbortSignal>()
        return load(signal)
      },
      timeoutMs: 10,
    },
  ])
  if (batched.isOk()) expectTypeOf(batched.data).toEqualTypeOf<boolean>()

  // Bare functions and tuples do not receive a signal.
  // @ts-expect-error the function needs a signal
  await catchErrorAll([load])
}

async function assertMatchAndAsyncThrowableContracts() {
  const load = async (id: number, force?: boolean) => ({ id, force })
  const safe = fromAsyncThrowable(load, [CustomError])
  expectTypeOf(safe).parameters.toEqualTypeOf<[id: number, force?: boolean]>()

  const result = await safe(1)
  if (result.isOk()) expectTypeOf(result.data.id).toEqualTypeOf<number>()
  if (result.isErr()) expectTypeOf(result.error).toEqualTypeOf<CustomError>()

  const matched = result.match({
    ok: (data) => data.id,
    err: (error) => {
      expectTypeOf(error).toEqualTypeOf<CustomError>()
      return error.message
    },
  })
  expectTypeOf(matched).toEqualTypeOf<number | string>()
  expectTypeOf(result.getOrElseWith(() => null)).toEqualTypeOf<{
    id: number
    force: boolean | undefined
  } | null>()

  // @ts-expect-error both states must be handled
  result.match({ ok: () => 1 })

  const unfiltered = await fromAsyncThrowable(load)(1)
  if (unfiltered.isErr()) expectTypeOf(unfiltered.error).toEqualTypeOf<Error>()
}

async function assertPartitionContracts(users: Result<{ id: number }, CustomError>[]) {
  const same = partition(users)
  expectTypeOf(same.ok).toEqualTypeOf<{ id: number }[]>()
  expectTypeOf(same.err).toEqualTypeOf<CustomError[]>()

  const batch = await catchErrorAll([() => 1, [() => 'two', [CustomError]]])
  const mixed = partition(batch)
  expectTypeOf(mixed.ok).toEqualTypeOf<(number | string)[]>()
  expectTypeOf(mixed.err).toEqualTypeOf<(Error | CustomError)[]>()

  const combined = combine([users[0], ok('a')])
  if (combined.isOk()) expectTypeOf(combined.data).toEqualTypeOf<[{ id: number }, string]>()
  if (combined.isErr()) expectTypeOf(combined.error).toEqualTypeOf<CustomError>()

  const all = combineAll([users[0], ok('a')])
  if (all.isOk()) expectTypeOf(all.data).toEqualTypeOf<[{ id: number }, string]>()
  if (all.isErr()) expectTypeOf(all.error).toEqualTypeOf<CustomError[]>()

  const literal = partition([ok(1), err('fail')])
  expectTypeOf(literal.ok).toEqualTypeOf<number[]>()
  expectTypeOf(literal.err).toEqualTypeOf<string[]>()
}

async function assertStreamContracts(response: Response, chunks: AsyncIterable<string>) {
  for await (const result of catchAsyncGenerator(response.body!, [CustomError])) {
    if (result.isOk()) expectTypeOf(result.data).toEqualTypeOf<Uint8Array<ArrayBuffer>>()
    else expectTypeOf(result.error).toEqualTypeOf<CustomError>()
  }
  for await (const result of catchAsyncGenerator(() => chunks)) {
    if (result.isOk()) expectTypeOf(result.data).toEqualTypeOf<string>()
    else expectTypeOf(result.error).toEqualTypeOf<Error>()
  }
}

async function assertChainingContracts(save: (id: number) => Promise<Result<string, TypeError>>) {
  const chain = catchError(async () => 1, [CustomError])
    .map(async (value) => value + 1)
    .tap(async (value) => expectTypeOf(value).toEqualTypeOf<number>())
    .andThen(save)
  expectTypeOf(chain).toEqualTypeOf<ResultPromise<string, CustomError | TypeError>>()

  // It is still a Promise of a Result.
  const plain: AsyncResult<string, CustomError | TypeError> = chain
  const [error, data] = await plain
  if (error) expectTypeOf(error).toEqualTypeOf<CustomError | TypeError>()
  else expectTypeOf(data).toEqualTypeOf<string>()

  const recovered = chain.orElse((error) => {
    expectTypeOf(error).toEqualTypeOf<CustomError | TypeError>()
    return ok(null)
  })
  expectTypeOf(recovered).toEqualTypeOf<ResultPromise<string | null, never>>()

  const branches = catchError(() => 1).andThen(async (value) =>
    value > 0 ? ok(value) : err('negative' as const),
  )
  expectTypeOf(branches).toEqualTypeOf<ResultPromise<number, Error | 'negative'>>()

  expectTypeOf(chain.mapErr(async () => 404)).toEqualTypeOf<ResultPromise<string, number>>()
  expectTypeOf(chain.unwrap()).toEqualTypeOf<Promise<string>>()
  expectTypeOf(chain.getOrElse(0)).toEqualTypeOf<Promise<string | number>>()
  expectTypeOf(chain.getOrElseWith(async () => 0)).toEqualTypeOf<Promise<string | number>>()
  expectTypeOf(chain.match({ ok: async () => 1, err: () => 'failed' })).toEqualTypeOf<
    Promise<number | string>
  >()
  expectTypeOf(fromAsyncThrowable(async (id: number) => id)(1).map(String)).toEqualTypeOf<
    ResultPromise<string, Error>
  >()
}

function assertRetryContracts() {
  const plain = retry(async ({ attempt }) => attempt, {
    shouldRetry: (error) => {
      expectTypeOf(error).toEqualTypeOf<Error>()
      return true
    },
  })
  expectTypeOf(plain).toEqualTypeOf<ResultPromise<number, Error | CancelledError>>()

  const filtered = retry(() => 'value', {
    errorsToCatch: [CustomError],
    delayMs: (error) => {
      expectTypeOf(error).toEqualTypeOf<CustomError>()
      return error.code.length
    },
  })
  expectTypeOf(filtered).toEqualTypeOf<ResultPromise<string, CustomError | CancelledError>>()
}

async function assertMapStreamContracts(ids: AsyncIterable<number>) {
  for await (const result of mapStream(ids, async (id, index) => `${id + index}`)) {
    if (result.isOk()) expectTypeOf(result.data).toEqualTypeOf<string>()
    else expectTypeOf(result.error).toEqualTypeOf<Error>()
  }
  for await (const result of mapStream(ids, (id) => id, [CustomError])) {
    if (result.isErr()) expectTypeOf(result.error).toEqualTypeOf<CustomError | StreamError>()
  }
}

async function assertConcurrencyContracts() {
  const [one, two] = await catchErrorAll([() => 1, [() => 'two', [CustomError]]], {
    concurrency: 1,
  })
  if (one.isOk()) expectTypeOf(one.data).toEqualTypeOf<number>()
  if (two.isErr()) expectTypeOf(two.error).toEqualTypeOf<CustomError>()
}

function assertAbstractFilterContracts() {
  abstract class DomainError extends Error {
    abstract readonly code: string
  }
  const result = catchErrorSync(() => 1, [DomainError])
  if (result.isErr()) expectTypeOf(result.error.code).toEqualTypeOf<string>()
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
void assertBatchTimeoutAndHandlerContracts
void assertMatchAndAsyncThrowableContracts
void assertAbortSignalContracts
void assertPartitionContracts
void assertAbstractFilterContracts
void assertStreamContracts
void assertConcurrencyContracts
void assertChainingContracts
void assertRetryContracts
void assertMapStreamContracts
