<p align="center">
  <a href="https://catcher-docs.vercel.app">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="assets/readme/banner-dark.svg">
      <img src="assets/readme/banner-light.svg" width="100%" alt="Catcher: errors as values for TypeScript, without try/catch">
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://catcher-docs.vercel.app">Documentation</a> ·
  <a href="https://www.npmjs.com/package/@catcherjs/core">npm</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

Catcher is a TypeScript library that returns errors instead of throwing them. Every operation gives you a `Result`,
which you can destructure as in Go or chain as in Rust.

- [Highlights](#highlights)
- [Install](#install)
- [Usage](#usage)
- [API](#api)
- [Use it with a coding agent](#use-it-with-a-coding-agent)
- [Build it yourself](#build-it-yourself)
- [How the code is organized](#how-the-code-is-organized)
- [License](#license)

## Highlights

| | |
|---|---|
| **Two styles** | `const [error, data] = ...` or `result.map(...).getOrElse(...)`, on the same value |
| **Typed errors** | Choose which error classes to catch; the others are thrown again |
| **Always an `Error`** | A thrown string, object or `null` arrives as an `UnknownError`, with the original value in `cause` |
| **Timeouts that cancel** | An `AbortSignal` stops the operation when the time runs out |
| **Retries** | Growing waits, filters and cancellation |
| **Batches** | Run many operations, with a concurrency limit, and get one typed `Result` for each |
| **Streams** | Read a generator or a `ReadableStream` one `Result` at a time |
| **Small** | No dependencies, about 2 kB compressed |

## Install

```sh
npm install @catcherjs/core
```

It also works with `pnpm add`, `yarn add` and `bun add`.

## Usage

**Destructure it.** The error comes first, so it is hard to forget:

```ts
import { catchError } from '@catcherjs/core'

const [error, user] = await catchError(fetchUser(id))

if (error) {
  console.error('Could not load the user', error.message)
  return
}

console.log(user.name)
```

**Or chain it.** Each step waits for the previous one, and runs only if it succeeded:

```ts
import { catchError } from '@catcherjs/core'

const message = await catchError(fetchUser(id))
  .map((user) => user.name)
  .andThen((name) => catchError(sendWelcome(name)))
  .match({
    ok: () => 'Welcome sent',
    err: (error) => `Could not send: ${error.message}`,
  })
```

A caught error is always an `Error`, so `if (error)` is safe. After `mapErr` or with your own `err(value)`, the error can be empty, such as `''` or `0`. In that case, check `result.isErr()`.

**Catch only what you expect.** Anything else is still thrown:

```ts
const result = await catchError(fetchUser(id), [NotFoundError, NetworkError])

if (result.isErr()) {
  result.error // NotFoundError | NetworkError
}
```

**Set a time limit.** The request is cancelled, not just ignored:

```ts
import { catchErrorWithTimeout, TimeoutError } from '@catcherjs/core'

const [error, response] = await catchErrorWithTimeout((signal) => fetch(url, { signal }), 5000)

if (error instanceof TimeoutError) {
  console.error('The server took too long')
}
```

**Try again.** The wait grows after each failure:

```ts
import { retry } from '@catcherjs/core'

const result = await retry(() => fetchUser(id), { attempts: 5, delayMs: 200 })
```

**Run many at once.** One failure does not stop the others, and `concurrency` limits how many run together:

```ts
import { catchErrorAll, partition } from '@catcherjs/core'

const results = await catchErrorAll(
  emails.map((email) => () => send(email)),
  { concurrency: 5 },
)
const { ok: sent, err: failed } = partition(results)
```

**Read a stream.** The chunks that arrived before a failure are kept:

```ts
import { catchAsyncGenerator } from '@catcherjs/core'

for await (const chunk of catchAsyncGenerator(response.body!)) {
  if (chunk.isErr()) break
  write(chunk.data)
}
```

## API

| Function | What it does |
|---|---|
| `catchError` | Runs a Promise or a function and returns a `Result` |
| `catchErrorSync` | The same, for synchronous code |
| `catchErrorWithTimeout` | Adds a time limit and an `AbortSignal` |
| `retry` | Runs an operation again when it fails |
| `catchErrorAll`, `catchErrorAllSync` | Run many operations, one `Result` for each |
| `catchGenerator`, `catchAsyncGenerator` | Turn each value of a generator or stream into a `Result` |
| `mapStream` | Processes every item of a stream, one `Result` for each |
| `combine`, `combineAll` | Join many Results into one, with the first error or all of them |
| `partition` | Separates successes from failures |
| `fromNullable`, `fromThrowable`, `fromAsyncThrowable`, `fromPromise` | Adapt existing values and functions |
| `ok`, `err` | Create a `Result` |
| `ResultPromise` | What async functions return: a Promise with the methods of a `Result` |

<details>
<summary>Methods of a Result</summary>

| Method | What it does |
|---|---|
| `isOk()`, `isErr()` | Check the state and narrow the type |
| `match({ ok, err })` | Handles both states and returns a value |
| `unwrap()` | Returns the data or throws the error |
| `unwrapErr()` | Returns the error or throws |
| `getOrElse(value)` | Returns the data or a fallback |
| `getOrElseWith(fn)` | Returns the data or a fallback computed from the error |
| `map(fn)`, `mapErr(fn)` | Transform the data or the error |
| `andThen(fn)`, `flatMap(fn)` | Continue with another operation that returns a `Result` |
| `orElse(fn)` | Recovers from an error |
| `tap(fn)`, `tapErr(fn)` | Run a side effect, such as logging |
| `toPromise()` | Converts back to a Promise |

</details>

The [documentation](https://catcher-docs.vercel.app) explains each one, in English and Portuguese.

Coming from 1.x? The [changelog](CHANGELOG.md) lists what changed in 2.0 and what to do about it.

## Use it with a coding agent

This repository has a skill that teaches coding agents how to use Catcher:

```sh
npx skills add https://github.com/AfranioCaires/catcher --skill catcher
```

## Build it yourself

You need [Node.js](https://nodejs.org/) 24 and [pnpm](https://pnpm.io/installation).

```sh
git clone https://github.com/AfranioCaires/catcher
cd catcher
pnpm install
pnpm build
```

| Command | What it does |
|---|---|
| `pnpm test` | Runs the tests and the type checks; coverage must stay at 100% |
| `pnpm lint` | Checks the code with oxlint |
| `pnpm format` | Formats the code with oxfmt |
| `pnpm --filter @catcher/docs dev` | Opens the website locally |

## How the code is organized

```
packages/catcher/    the library
  src/
    core/            Result, the catchers and the error filters
    batch/           catchErrorAll and catchErrorAllSync
    generators/      sync and async generators
    utils/           combinators and adapters
  tests/             behavior and type contracts
packages/docs/       the website, in Next.js
  content/           the pages, in English and Portuguese
skills/catcher/      the skill for coding agents
scripts/             release checks and the test of the packed package
```

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to propose a change and how releases work.

## License

[MIT](LICENSE.md).
