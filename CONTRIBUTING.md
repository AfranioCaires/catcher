# Contributing to Catcher

Thank you for your interest in contributing to Catcher! We welcome all contributions, from bug fixes to new features and documentation improvements.

## Development Workflow

This project is a monorepo managed by [pnpm](https://pnpm.io/).

### Prerequisites

- [Node.js](https://nodejs.org/) (latest LTS recommended)
- [pnpm](https://pnpm.io/installation)

### Getting Started

1. Clone the repository:
   ```bash
   git clone https://github.com/AfranioCaires/catcher.git
   cd catcher
   ```

2. Install dependencies:
   ```bash
   pnpm install
   ```

3. Build all packages:
   ```bash
   pnpm build
   ```

### Project Structure

- `packages/catcher`: The core library (`@catcherjs/core`).
- `packages/docs`: The documentation website.

### Running Tests

We use [Vitest](https://vitest.dev/) for testing.

```bash
# Run tests for all packages
pnpm test

# Run tests in watch mode for the core library
pnpm --filter @catcherjs/core test:watch
```

### Linting and Formatting

We use [Oxc](https://oxc.rs/) tools (`oxlint` and `oxfmt`) for maximum performance.

```bash
# Lint all packages
pnpm lint

# Format all packages
pnpm format
```

## Pull Request Process

1. Create a new branch for your changes.
2. Ensure your changes follow the project's coding style and pass all tests.
3. Update the documentation if necessary.
4. Submit a pull request with a clear description of your changes.

## Releasing

Merging a version bump publishes it. Do not create tags or run `npm publish` by hand.

1. Add changes to `[Unreleased]` in `CHANGELOG.md` as they land. Put breaking ones under `### Breaking`.
2. To release, open a pull request that bumps `version` in `packages/catcher/package.json` and moves the `[Unreleased]` entries to `## [x.y.z] - YYYY-MM-DD`.
3. Merge it. The `Release` workflow tests and publishes the package, waits for npm, installs the published version, then creates the `vx.y.z` tag and the GitHub Release from the changelog.

Run `pnpm release:check` to validate a release locally. CI rejects a release that still has `[Unreleased]` entries, or that has a `Breaking` section without a new major version.

If the `Verify and create GitHub Release` job fails, use **Re-run failed jobs**: it does not publish again.

### Fixing an older version

Create a branch such as `1.x` from the last tag of that version, then open the release pull request against it. The branch needs the current `.github/workflows` and `scripts` directories and the root `package.json` scripts; tags up to `v1.0.5` do not have them. Versions lower than the newest one are published under a tag such as `latest-1`, so `latest` does not move back.

### npm access

Publishing uses an npm Trusted Publisher for `AfranioCaires/catcher` and `publish.yml`. Both are case-sensitive. A new configuration expires if nothing is published before the date shown on npm.

## Code of Conduct

Please be respectful and professional in all your interactions within the project.

## License

By contributing to Catcher, you agree that your contributions will be licensed under the MIT License.
