<p align="center">
  <a href="https://catcher-docs.vercel.app">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/AfranioCaires/catcher/main/assets/readme/banner-dark.svg">
      <img src="https://raw.githubusercontent.com/AfranioCaires/catcher/main/assets/readme/banner-light.svg" width="100%" alt="Catcher: errors as values for TypeScript, without try/catch">
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://catcher-docs.vercel.app">Documentation</a> ·
  <a href="https://github.com/AfranioCaires/catcher">GitHub</a> ·
  <a href="https://github.com/AfranioCaires/catcher/blob/main/CHANGELOG.md">Changelog</a>
</p>

Catcher is a TypeScript library that returns errors instead of throwing them. Every operation gives you a `Result`, which you can destructure as in Go or chain as in Rust. It has no dependencies.

```sh
npm install @catcherjs/core
```

## Core Concepts

### Destructuring (Tuple API)

This approach mimics the error handling style found in languages like Go.

```typescript
import { catchErrorSync } from '@catcherjs/core'

const [error, data] = catchErrorSync(() => JSON.parse('{"valid": true}'))

if (error) {
  console.error('Parse failed', error)
  return
}

console.log(data.valid)
```

### Fluent Object API

This approach uses fluent methods to check the status and retrieve values.

```typescript
import { catchError } from '@catcherjs/core'

const result = await catchError(fetchUser(1))

if (result.isOk()) {
  console.log(result.data.name)
} else {
  console.error(result.error)
}
```

## API Reference

### Async Operations

#### catchError(promiseOrFn, errorsToCatch?)

Wraps a Promise or a function that returns a Promise and returns a standardized Result object.

```typescript
const [error, data] = await catchError(fetchData())

const [error, data] = await catchError(() => fetchData())
```

#### catchErrorWithTimeout(promiseOrFn, timeoutMs, errorsToCatch?)

Handles operations that might hang by adding a timeout. Accepts a Promise or a function that returns a value or Promise.
Timeout failures are always returned as errors. When `errorsToCatch` is provided, operation errors outside that list are re-thrown.
Timeouts return an exported `TimeoutError`, so you can detect them with `instanceof`. `Infinity` and values above 2^31 - 1 ms never time out.

A function receives an `AbortSignal`, aborted when the time runs out:

```typescript
const result = await catchErrorWithTimeout((signal) => fetch(url, { signal }), 5000)
```

### Generator Operations

#### catchGenerator(generatorOrFactory, errorsToCatch?)

Lazily wraps every yielded value in `ok`. A caught failure is yielded once as `err`, then iteration completes.

```typescript
import { catchGenerator } from '@catcherjs/core'

class RowError extends Error {}

function* readRows() {
  yield { id: 1 }
  throw new RowError('Invalid row')
}

for (const result of catchGenerator(readRows, [RowError, TypeError])) {
  if (result.isErr()) {
    console.error(result.error)
    break
  }

  console.log(result.data.id)
}
```

#### catchAsyncGenerator(generatorOrFactory, errorsToCatch?)

Provides the same lazy Result stream for `AsyncGenerator` sources and any other `AsyncIterable`, such as `response.body`.

```typescript
import { catchAsyncGenerator } from '@catcherjs/core'

for await (const result of catchAsyncGenerator(streamPages())) {
  if (result.isErr()) {
    console.error(result.error)
    break
  }

  console.log(result.data)
}
```

Both wrappers preserve values sent through `.next()`, expose a successful final `return` as `ok(...)` to manual iterator consumers, and close the source when iteration stops early. If the source throws in `finally` after an early stop, that error is thrown to the consumer.

#### mapStream(source, fn, errorsToCatch?)

Processes a stream item by item and yields one Result for each. An item that fails does not stop the others. If the stream itself fails, the last value is a `StreamError`.

### Retry

#### retry(fn, options?)

Runs an operation again when it fails, waiting longer after each failure. Only use it for operations that are safe to repeat.

```typescript
const result = await retry(() => fetchUser(1), { attempts: 5, delayMs: 200 })
```

Options: `attempts`, `delayMs`, `shouldRetry`, `errorsToCatch` and `signal`.

### Batch Operations

#### catchErrorAll(inputs, options?)

Runs many operations and returns one Result for each. Pass functions and `concurrency` to limit how many run at the same time.

```typescript
const results = await catchErrorAll(
  emails.map((email) => () => sendEmail(email)),
  { concurrency: 5 },
)
```

### Sync Operations

#### catchErrorSync(fn, errorsToCatch?)

Executes a synchronous function and catches any errors.

```typescript
const [error, data] = catchErrorSync(() => JSON.parse(rawJson))
```

### Error Types and Filters

Without `errorsToCatch`, the error type is `Error`. JavaScript can throw any value, so anything that is not an `Error` is wrapped in an exported `UnknownError`, with the original value in `cause`. This makes `if (error)` safe even for `throw null`. After `mapErr` or with your own `err(value)`, the error can be empty, such as `''` or `0`, so check `isErr()` instead. With a constructor array, Catcher infers the selected class union and re-throws non-matching failures.

```typescript
const result = await catchError(loadUser, [NetworkError, ValidationError])

if (result.isErr()) {
  // NetworkError | ValidationError
  console.error(result.error.message)
}
```

### Result API

The Result object provides a rich set of methods for chaining and transforming data:

- isOk() / isErr(): Type guards to check the status.
- unwrap(): Returns data or throws the error.
- getOrElse(fallback): Returns data or a default value.
- getOrElseWith(fn): Returns data or a value computed from the error.
- match({ ok, err }): Handles both states and returns a value.
- map(fn): Transforms successful data.
- mapErr(fn): Transforms errors.
- andThen(fn): Chains another operation that returns a Result.
- orElse(fn): Recovers from an error.
- tap(fn) / tapErr(fn): Triggers side-effects (e.g., logging).
- toPromise(): Converts the Result back to a Promise.

Async functions return a `ResultPromise`, a Promise with these methods, so steps can be chained before `await`. Async callbacks are awaited:

```typescript
const name = await catchError(fetchUser(1))
  .map((user) => user.name)
  .getOrElse('Guest')
```

## License

[MIT](https://github.com/AfranioCaires/catcher/blob/main/LICENSE.md).
