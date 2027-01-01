# API Reference - Catcher

```ts
type ErrorClass = abstract new (...args: any[]) => Error;
type CaughtError<C extends readonly ErrorClass[]> =
  C extends readonly [] ? Error :
  number extends C['length'] ? Error :
  InstanceType<C[number]>;
```

```ts
class UnknownError extends Error { readonly cause: unknown } // wraps thrown values that are not an Error
class TimeoutError extends Error {} // returned by catchErrorWithTimeout
class CancelledError extends Error { readonly cause: unknown } // returned by retry when its signal is aborted
class StreamError extends Error { readonly cause: Error } // yielded by mapStream when the stream itself fails
```

## catchError

```ts
function catchError<T>(
  promiseOrFn: Promise<T> | (() => T | Promise<T>),
): ResultPromise<T, Error>;

function catchError<T, const C extends readonly ErrorClass[]>(
  promiseOrFn: Promise<T> | (() => T | Promise<T>),
  errorsToCatch: C,
): ResultPromise<T, CaughtError<C>>;
```

## catchErrorWithTimeout

```ts
function catchErrorWithTimeout<T>(
  promiseOrFn: Promise<T> | ((signal: AbortSignal) => T | Promise<T>),
  timeoutMs: number,
): ResultPromise<T, Error>;

function catchErrorWithTimeout<T, const C extends readonly ErrorClass[]>(
  promiseOrFn: Promise<T> | ((signal: AbortSignal) => T | Promise<T>),
  timeoutMs: number,
  errorsToCatch: C,
): ResultPromise<T, CaughtError<C> | TimeoutError>;
```

## catchErrorSync

```ts
function catchErrorSync<T>(
  fn: () => T,
): Result<T, Error>;

function catchErrorSync<T, const C extends readonly ErrorClass[]>(
  fn: () => T,
  errorsToCatch: C,
): Result<T, CaughtError<C>>;
```

## catchGenerator / catchAsyncGenerator

```ts
function catchGenerator<Y, R, N>(
  source: Generator<Y, R, N> | (() => Generator<Y, R, N>),
): Generator<Result<Y, Error>, Result<R, Error> | undefined, N>;

function catchGenerator<Y, R, N, const C extends readonly ErrorClass[]>(
  source: Generator<Y, R, N> | (() => Generator<Y, R, N>),
  errorsToCatch: C,
): Generator<Result<Y, CaughtError<C>>, Result<R, CaughtError<C>> | undefined, N>;

function catchAsyncGenerator<Y, R, N>(
  source: AsyncGenerator<Y, R, N> | (() => AsyncGenerator<Y, R, N>),
): AsyncGenerator<Result<Y, Error>, Result<R, Error> | undefined, N>;

// Any AsyncIterable works too, such as response.body
function catchAsyncGenerator<Y>(
  source: AsyncIterable<Y> | (() => AsyncIterable<Y>),
  errorsToCatch?: readonly ErrorClass[],
): AsyncGenerator<Result<Y, Error>, Result<unknown, Error> | undefined, unknown>;

function catchAsyncGenerator<Y, R, N, const C extends readonly ErrorClass[]>(
  source: AsyncGenerator<Y, R, N> | (() => AsyncGenerator<Y, R, N>),
  errorsToCatch: C,
): AsyncGenerator<Result<Y, CaughtError<C>>, Result<R, CaughtError<C>> | undefined, N>;
```

## mapStream

```ts
function mapStream<T, U, const C extends readonly ErrorClass[]>(
  source: AsyncIterable<T> | (() => AsyncIterable<T>),
  fn: (item: T, index: number) => U,
  errorsToCatch?: C,
): AsyncGenerator<Result<Awaited<U>, CaughtError<C> | StreamError>, void, undefined>;
```

## retry

```ts
function retry<T, const C extends readonly ErrorClass[] = readonly []>(
  fn: (context: { attempt: number; signal: AbortSignal }) => T | Promise<T>,
  options?: {
    attempts?: number; // total, default 3
    delayMs?: number | ((error: CaughtError<C>, attempt: number) => number); // default 200, doubles up to 30 s
    shouldRetry?: (error: CaughtError<C>, attempt: number) => boolean;
    errorsToCatch?: C; // other errors are thrown at once
    signal?: AbortSignal;
  },
): ResultPromise<T, CaughtError<C> | CancelledError>;
```

## catchErrorAll

```ts
type CatchErrorAllInput<T> =
  | Promise<T>
  | (() => T | Promise<T>)
  | readonly [Promise<T> | (() => T | Promise<T>)]
  | readonly [Promise<T> | (() => T | Promise<T>), readonly ErrorClass[]]
  | readonly [Promise<T> | (() => T | Promise<T>), readonly ErrorClass[], (error: Error) => T | void | Promise<T | void>]
  | {
      promise: Promise<T> | ((signal: AbortSignal) => T | Promise<T>);
      timeoutMs?: number;
      errorsToCatch?: readonly ErrorClass[];
      handler?: (error: Error) => T | void | Promise<T | void>;
    };

function catchErrorAll<const T extends readonly CatchErrorAllInput<any>[]>(
  inputs: T,
  options?: { concurrency?: number }, // pass functions: a started Promise runs outside the limit
): Promise<{ -readonly [K in keyof T]: Result<InferInput<T[K]> | Awaited<InferFallback<T[K]>>, InferBatchError<T[K]>> }>;
```

## catchErrorAllSync

```ts
type CatchErrorAllSyncInput<T> =
  | (() => T)
  | readonly [() => T]
  | readonly [() => T, readonly ErrorClass[]]
  | readonly [() => T, readonly ErrorClass[], (error: Error) => T | void]
  | { fn: () => T; errorsToCatch?: readonly ErrorClass[]; handler?: (error: Error) => T | void };

function catchErrorAllSync<const T extends readonly CatchErrorAllSyncInput<any>[]>(
  inputs: T,
): { -readonly [K in keyof T]: Result<InferInputSync<T[K]> | InferFallback<T[K]>, InferBatchError<T[K]>> };
```

## combine

```ts
function combine<T extends readonly Result<any, any>[]>(
  results: [...T],
): Result<{ [K in keyof T]: UnwrapOk<T[K]> }, UnwrapErr<T[number]>>;
```

## combineAll

```ts
function combineAll<T extends readonly Result<any, any>[]>(
  results: [...T],
): Result<{ [K in keyof T]: UnwrapOk<T[K]> }, UnwrapErr<T[number]>[]>;
```

## partition

```ts
function partition<const T extends readonly Result<any, any>[]>(
  results: T,
): { ok: UnwrapOk<T[number]>[]; err: UnwrapErr<T[number]>[] };
```

## fromNullable

```ts
function fromNullable<T, E>(value: T | null | undefined, error: E): Result<T, E>;
```

## fromThrowable

```ts
function fromThrowable<T, Args extends any[]>(
  fn: (...args: Args) => T,
): (...args: Args) => Result<T, Error>;

function fromThrowable<T, Args extends any[], const C extends readonly ErrorClass[]>(
  fn: (...args: Args) => T,
  errorsToCatch: C,
): (...args: Args) => Result<T, CaughtError<C>>;
```

## fromAsyncThrowable

```ts
function fromAsyncThrowable<T, Args extends any[]>(
  fn: (...args: Args) => T | Promise<T>,
): (...args: Args) => ResultPromise<T, Error>;

function fromAsyncThrowable<T, Args extends any[], const C extends readonly ErrorClass[]>(
  fn: (...args: Args) => T | Promise<T>,
  errorsToCatch: C,
): (...args: Args) => ResultPromise<T, CaughtError<C>>;
```

## fromPromise

```ts
function fromPromise<T>(
  promiseOrFn: Promise<T> | (() => T | Promise<T>),
): ResultPromise<T, Error>;

function fromPromise<T, const C extends readonly ErrorClass[]>(
  promiseOrFn: Promise<T> | (() => T | Promise<T>),
  errorsToCatch: C,
): ResultPromise<T, CaughtError<C>>;
```

## ok / err

```ts
function ok<T>(data: T): Result<T, never>;
function err<E>(error: E): Result<never, E>;
```

## ResultMethods (methods on the Result object)

```ts
interface ResultMethods<T, E> {
  isOk(): this is ResultSuccess<T, E>;
  isErr(): this is ResultFailure<T, E>;
  unwrap(): T;
  unwrapErr(): E;
  getOrElse<D>(defaultValue: D): T | D;
  getOrElseWith<D>(fn: (error: E) => D): T | D;
  match<A, B>(handlers: { ok: (data: T) => A; err: (error: E) => B }): A | B;
  map<U>(fn: (data: T) => U): Result<U, E>;
  mapErr<F>(fn: (error: E) => F): Result<T, F>;
  andThen<U, F>(fn: (data: T) => Result<U, F>): Result<U, E | F>;
  flatMap<U, F>(fn: (data: T) => Result<U, F>): Result<U, E | F>;
  orElse<U, F>(fn: (error: E) => Result<U, F>): Result<T | U, F>;
  tap(fn: (data: T) => void): Result<T, E>;
  tapErr(fn: (error: E) => void): Result<T, E>;
  toPromise(): Promise<T>;
}
```

## ResultPromise (returned by the async catchers)

```ts
// A regular Promise of a Result, with chaining. Async callbacks are awaited.
class ResultPromise<T, E = Error> extends Promise<Result<T, E>> {
  static from<T, E>(result: Result<T, E> | PromiseLike<Result<T, E>>): ResultPromise<T, E>;
  map<U>(fn: (data: T) => U): ResultPromise<Awaited<U>, E>;
  mapErr<F>(fn: (error: E) => F): ResultPromise<T, Awaited<F>>;
  andThen<U, F>(fn: (data: T) => Result<U, F> | PromiseLike<Result<U, F>>): ResultPromise<U, E | F>;
  flatMap: same as andThen;
  orElse<U, F>(fn: (error: E) => Result<U, F> | PromiseLike<Result<U, F>>): ResultPromise<T | U, F>;
  tap(fn: (data: T) => unknown): ResultPromise<T, E>;
  tapErr(fn: (error: E) => unknown): ResultPromise<T, E>;
  match<A, B>(handlers: { ok: (data: T) => A; err: (error: E) => B }): Promise<Awaited<A> | Awaited<B>>;
  getOrElse<D>(defaultValue: D): Promise<T | D>;
  getOrElseWith<D>(fn: (error: E) => D): Promise<T | Awaited<D>>;
  unwrap(): Promise<T>;
}
```
