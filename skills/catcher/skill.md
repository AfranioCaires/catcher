---
name: catcher
description: >
  Complete usage guide for the Catcher library for error handling with the Result pattern (Ok/Err) in TypeScript.
  Use this skill ALWAYS whenever the user mentions catchError, catchErrorSync, catchErrorAll, catchGenerator, catchAsyncGenerator, Result, ok(), err(), combine, fromNullable, fromThrowable, fromPromise, or asks to handle errors without try/catch in TypeScript.
  Also trigger when the user wants to convert Promises or generator streams to Result, chain operations that can fail, combine multiple results, or use the Railway-Oriented Programming (ROP) pattern in the project.
---

# Catcher - Usage Guide

TypeScript library for functional error handling using the Result<T, E> type.
Eliminates try/catch blocks scattered throughout the code and makes the error flow explicit and composable.

## Imports

```ts
import {
  catchError,
  catchErrorSync,
  catchErrorWithTimeout,
  catchErrorAll,
  catchErrorAllSync,
  catchGenerator,
  catchAsyncGenerator,
  combine,
  combineAll,
  partition,
  fromNullable,
  fromThrowable,
  fromAsyncThrowable,
  fromPromise,
  ok,
  err,
  TimeoutError,
  UnknownError,
  ResultPromise,
  Result,
  AsyncResult,
} from "@catcherjs/core";
```

---

## 1. Fundamental Types

| Type                | Description                                       |
| ------------------- | ------------------------------------------------- |
| Result<T, E>        | Success (ok) or failure (err) [E, undefined] \| [undefined, T] |
| AsyncResult<T, E>   | Promise<Result<T, E>>                             |
| ResultPromise<T, E> | AsyncResult with the methods of a Result          |
| ResultSuccess<T, E> | Success result (type guard)                       |
| ResultFailure<T, E> | Failure result (type guard)                       |

```ts
const success = ok(42);
const failure = err(new Error("Oops"));
```

---

## 2. Catching Errors

### catchError - Promise or Function → Result

```ts
const result = await catchError(fetch("/api/data"));

const result2 = await catchError(() => fetchUser(id), [NetworkError, TimeoutError]);
```

### catchErrorWithTimeout - with timeout

```ts
const result = await catchErrorWithTimeout((signal) => fetch(url, { signal }), 5000);
```

### catchErrorSync - synchronous function → Result

```ts
const result = catchErrorSync(() => JSON.parse(rawJson));
const result2 = catchErrorSync(() => riskyOp(), [TypeError]);
```

`error` is always an `Error`. Thrown values that are not one (strings, plain objects, `null`) are wrapped in `UnknownError`, with the original value in `error.cause`.

---

## 3. Generator Streams

Both wrappers stay lazy, emit `ok` for each yielded value, emit one `err` for a caught failure, and close the source when iteration stops early. If the source throws in `finally` after an early stop, that error is thrown to the consumer.

```ts
for (const result of catchGenerator(readRows, [RowError, TypeError])) {
  if (result.isErr()) break;
  console.log(result.data);
}

for await (const result of catchAsyncGenerator(streamPages())) {
  if (result.isErr()) break;
  console.log(result.data);
}
```

`catchAsyncGenerator` also accepts any `AsyncIterable`, such as `response.body`.

---

## 4. Checking and Extracting the Result

```ts
const result = await catchError(getUser(id));

if (result.isOk()) console.log(result.data);
if (result.isErr()) console.log(result.error);

if (result.isErr()) {
  console.log(result.error.message);
} else {
  console.log(result.data.status);
}

result.data;
result.error;

const data = result.unwrap();
const error = result.unwrapErr();

const value = result.getOrElse(0);
```

---

## 5. Chaining (Fluent API)

```ts
const name = await catchError(getUser(id))
  .map((user) => user.name.toUpperCase())
  .mapErr((e) => new AppError("User not found"))
  .andThen((name) => catchErrorSync(() => validateName(name)))
  .tap(async (name) => audit.log(name))
  .tapErr((e) => logger.error(e))
  .getOrElse("Anonymous");
```

Async catchers return a `ResultPromise`, a Promise with these methods. Do not write `.then((r) => r.map(...))`.
Async callbacks are awaited. A callback that throws rejects the Promise; for a step that may fail, return `catchError(...)` from `.andThen`.
Use `ResultPromise.from(promise)` to chain from a function that returns `Promise<Result>`.

| Method                      | When to use                               |
| --------------------------- | ----------------------------------------- |
| .map(fn)                    | Transform the success value               |
| .mapErr(fn)                 | Transform the error                       |
| .andThen(fn) / .flatMap(fn) | Chain operation that returns Result       |
| .orElse(fn)                 | Recover from an error with a new Result   |
| .tap(fn)                    | Side-effect on success (log, cache, etc.) |
| .tapErr(fn)                 | Side-effect on error                      |
| .match({ ok, err })         | Handle both states and return a value     |
| .getOrElseWith(fn)          | Compute a fallback from the error         |
| .toPromise()                | Convert back to Promise (rejects if err)  |

---

## 6. Batch Operations

### catchErrorAll - Promises or direct-return functions in parallel

```ts
const [r1, r2] = await catchErrorAll([fetchUser(1), fetchPosts(1)]);

const results = await catchErrorAll([
  fetchUser(1),
  [fetchProfile(1), [NetworkError]],
  [fetchSettings(1), [DBError], (e) => defaultSettings],
  {
    promise: longQuery(),
    timeoutMs: 3000,
    errorsToCatch: [TimeoutError],
    handler: (e) => [],
  },
]);
```

Limit how many run at once by passing functions and `concurrency`:

```ts
const sent = await catchErrorAll(emails.map((email) => () => sendEmail(email)), { concurrency: 5 });
```

### catchErrorAllSync - multiple synchronous functions

```ts
const [r1, r2, r3] = catchErrorAllSync([
  () => JSON.parse(a),
  [() => JSON.parse(b), [SyntaxError]],
  { fn: () => riskyOp(), handler: (e) => fallback },
]);
```

---

## 7. Combinators

### combine - stops at the first error

```ts
const result = combine([r1, r2, r3]);
```

### combineAll - collects all errors

```ts
const result = combineAll([r1, r2, r3]);
```

### partition - separates ok and err

```ts
const { ok: users, err: failures } = partition(results);
```

---

## 8. Utilities (Helpers)

### fromNullable - null/undefined → Result

```ts
const result = fromNullable(cache.get(key), new CacheError("miss"));
```

### fromThrowable - wraps function that might throw

```ts
const safeParseJSON = fromThrowable(JSON.parse, [SyntaxError]);
const result = safeParseJSON('{"ok": true}');
```

### fromAsyncThrowable - wraps async function

```ts
const safeFetchUser = fromAsyncThrowable(fetchUser, [NetworkError]);
const result = await safeFetchUser(1);
```

### fromPromise - readable alias for catchError

```ts
const result = await fromPromise(axios.get("/api"), [AxiosError]);
```

---

## 9. Common Patterns

### Sequential Chaining (Railway)

```ts
async function registerUser(dto: RegisterDTO): AsyncResult<User, AppError> {
  const emailResult = await catchError(checkEmailAvailable(dto.email));
  if (emailResult.isErr() || !emailResult.data) return err(new AppError("Email in use"));

  const hashResult = catchErrorSync(() => bcrypt.hashSync(dto.password, 10));
  if (hashResult.isErr()) return err(new AppError("Error generating hash"));

  const created = await catchError<User>(db.user.create({ ...dto, password: hashResult.data }));
  return created.mapErr(() => new AppError("Could not create user"));
}
```

### Parallel operations with fallback

```ts
const [userResult, prefsResult] = await catchErrorAll([
  fetchUser(id),
  { promise: fetchPrefs(id), handler: () => defaultPrefs },
]);

if (userResult.isErr()) return handleError(userResult.error);
const user = userResult.data;
const prefs = prefsResult.getOrElse(defaultPrefs);
```

### Validation accumulating errors

```ts
const results = catchErrorAllSync([
  [() => validateName(dto.name), [ValidationError]],
  [() => validateEmail(dto.email), [ValidationError]],
  [() => validateAge(dto.age), [ValidationError]],
]);

const { err: errors } = partition(results);
if (errors.length > 0) return err(errors);
```
