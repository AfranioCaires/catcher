/**
 * @file index.ts
 * @description Barrel file for the catch-error-lib.
 * Exports all public APIs for the library.
 */

export * from './core/types'
export * from './core/factories'
export * from './core/catchers'
export * from './core/result-promise'
export { UnknownError } from './core/error-filter'
export * from './utils/helpers'
export * from './utils/combinators'
export * from './batch/async'
export * from './batch/sync'
export * from './generators/async'
export * from './generators/sync'
