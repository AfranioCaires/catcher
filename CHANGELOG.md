# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

## [2.2.0] - 2026-12-31

### Added

- **Async Chaining**: `catchError`, `catchErrorWithTimeout`, `fromPromise` and functions made with `fromAsyncThrowable` return a `ResultPromise`: a regular Promise that also has `map`, `andThen`, `tap`, `match` and the other methods of a Result. Async callbacks are awaited. `ResultPromise.from` adds them to your own `Promise<Result>`.
- **retry**: Runs an operation again when it fails, waiting longer after each failure. It accepts filters, `shouldRetry` and an `AbortSignal`, which ends it with a `CancelledError`.
- **mapStream**: Processes a stream item by item and yields one `Result` for each, without stopping at an item that fails. If the stream itself fails, the last value is a `StreamError`.

### Fixed

- **Large Batches**: `catchErrorAll` no longer blocks the process for seconds with hundreds of thousands of functions. This was introduced in 2.1.0.
- **Invalid Batch Inputs**: A `null` in the array of `catchErrorAll` no longer leaves the failure of another operation unhandled, which could end the process. This was introduced in 2.1.0.

## [2.1.0] - 2026-12-28

### Added

- **Streams**: `catchAsyncGenerator` accepts any `AsyncIterable`, such as the `ReadableStream` in `response.body`. Stopping early cancels the stream.
- **Batch Concurrency**: `catchErrorAll(inputs, { concurrency: 5 })` limits how many operations run at the same time. The default is still no limit.

### Changed

- **Build**: The package is now built with tsdown. File names and exports are the same.

## [2.0.0] - 2026-12-27

### Breaking

- **Normalized Errors**: Caught values that are not an `Error` (strings, plain objects, `null`, `undefined`) are now wrapped in an exported `UnknownError`, with the original value in `cause`. Code that compared `error` with the thrown value must use `error.cause`.
- **Error Filters**: `errorsToCatch: [Error]` now also catches those values, and `[UnknownError]` selects only them. Unselected values are still re-thrown unchanged.
- **Filtered Error Inference**: Error constructor arrays now infer the union of selected error classes across catcher, helper, batch, and generator APIs.
- **Result Methods**: Methods now live on a shared prototype and need their Result. Call `result.unwrap()` instead of detaching it with `const { unwrap } = result`. Destructuring `error` and `data` is unchanged.
- **Function Arguments**: Functions passed to `catchErrorWithTimeout` and to the object form of `catchErrorAll` are now called with a signal. Wrap functions with optional parameters: `() => load()`.
- **Timeout Error Filtering**: `catchErrorWithTimeout` no longer captures operation errors outside `errorsToCatch`; timeout failures remain captured.
- **Stricter Batch Types**: Results with a `handler` include its return type in the data, and filtered inputs with `timeoutMs` include `TimeoutError` in the error. `catchErrorWithTimeout` reports `TimeoutError` instead of the generic `Error`. Code that ignored these cases may stop compiling.
- **Type Parameters**: Types are inferred from the arguments, and the type parameters of `partition` and of the APIs that accept filters have changed. Remove explicit ones such as `partition<User, Error>(...)` or `catchError<User, typeof ApiError>(...)`.

### Added

- **Cancellation on Timeout**: Functions passed to `catchErrorWithTimeout`, and to the object form of `catchErrorAll`, receive an `AbortSignal` that is aborted when the time runs out. The result is still a `TimeoutError`.
- **match**: `result.match({ ok, err })` handles both states and returns a value.
- **getOrElseWith**: Computes a fallback from the error, only on failure. `getOrElse` is unchanged.
- **fromAsyncThrowable**: Wraps an async function so it resolves to a `Result`. `fromThrowable` cannot catch rejections.
- **Generator Support**: Added lazy `catchGenerator` and `catchAsyncGenerator` APIs that wrap yielded values in `Result`, preserve final return values, forward `next()` input, and close their sources when iteration stops early. If the source fails in `finally` after an early stop, that error is thrown to the consumer.
- **Coverage Enforcement**: Added type-contract checks and mandatory 100% coverage thresholds for statements, branches, functions, and lines in `@catcherjs/core`.

### Changed

- **Result Performance**: Creating a Result is dozens of times faster and uses about 25 times less memory, because its methods are no longer recreated on every call.

### Deprecated

- **makeResult**: This internal helper was exported by accident. Use `ok` or `err`.

### Fixed

- **Mixed Results in partition**: `partition` now accepts Results of different types, such as the output of `catchErrorAll`.
- **Abstract Error Classes**: Error filters now accept abstract classes.
- **Batch Input Types**: `catchErrorAll` now accepts functions that return direct values as well as Promises, matching its runtime behavior and documentation.

## [1.0.5] - 2026-12-26

### Added

- **Identifiable Timeouts**: `catchErrorWithTimeout` now returns an exported `TimeoutError`, which extends `Error`, so timeouts can be detected with `instanceof`.

### Fixed

- **Thenables in Batches**: `catchErrorAll` no longer reports `ok(undefined)` without running awaitables that are not native Promises, such as lazy ORM queries.
- **Async Batch Handlers**: `catchErrorAll` now awaits handlers that return a Promise instead of storing the pending Promise as data.
- **Large Timeouts**: `Infinity` and timeouts above the `setTimeout` limit no longer expire almost immediately; they never time out.

### CI

- Publishing now runs the tests and checks that the tag matches the package version.
- The formatting job now fails on unformatted core library files instead of rewriting them.

## [1.0.4] - 2026-05-18

### Fixed

- **Robust Status Handling**: Fixed a critical bug where throwing `undefined` or `null` was incorrectly treated as a successful operation.
- **Type Narrowing**: Fixed an issue where destructuring `Result` as an object `{ data, error }` or tuple `[error, data]` would lose type narrowing.
- **Synchronous Throws in Timeouts**: Fixed a bug where synchronous exceptions thrown by functions passed to `catchErrorWithTimeout` would escape the handler.

### Changed

- **Refactored Result Type**: Refactored `Result` from an `Iterable` union to a true tuple union `[E, undefined] | [undefined, T]`. This provides perfect TypeScript narrowing during destructuring.
- **Improved catchError Overloads**: Added overloads to `catchError`, `fromPromise`, and `catchErrorWithTimeout` to better handle both Promise instances and function references.
- **Default Error Types**: Changed the default error type `E` from `any` to `Error` across the library for better type safety.
- **Batch Operations**: Improved return type inference for `catchErrorAll` and `catchErrorAllSync`.

## [1.0.0] - 2026-05-16

### Added

- Initial release of Catcher.
- Core `catchError` for asynchronous operations.
- Core `catchErrorSync` for synchronous operations.
- Fluent `Result` API with methods like `map`, `andThen`, `orElse`, `tap`, etc.
- Dual API support: Destructuring (tuple) and Object API.
- TypeScript 6 support with optimized type definitions.
- Monorepo structure managed by pnpm.
- High-performance linting and formatting with Oxc.
- Comprehensive documentation site.
