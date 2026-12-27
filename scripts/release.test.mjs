import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { checkPackage, checkRelease, compareVersions, distTag, parseChangelog } from './release.mjs'

const changelog = (unreleased, body, version = '1.1.0') =>
  parseChangelog(
    `# Changelog\r\n\n## [Unreleased]\n${unreleased}\n## [${version}] - 2026-01-02\n\n${body}\n\n## [1.0.5] - 2026-01-01\n\n- old\n`,
  )

describe('parseChangelog', () => {
  it('returns the trimmed body of each version', () => {
    assert.deepEqual(changelog('', '### Fixed\n\n- a'), [
      { version: 'Unreleased', body: '' },
      { version: '1.1.0', body: '### Fixed\n\n- a' },
      { version: '1.0.5', body: '- old' },
    ])
  })
})

describe('checkPackage', () => {
  const pkg = (owner, version = '1.1.0') => ({
    version,
    repository: { url: `git+https://github.com/${owner}/catcher.git` },
  })
  const base = { changelog: changelog('', '- a'), repository: 'AfranioCaires/catcher' }

  it('accepts a matching package', () => {
    assert.deepEqual(checkPackage({ ...base, pkg: pkg('AfranioCaires') }), [])
  })

  it('rejects a repository URL with different casing', () => {
    assert.match(checkPackage({ ...base, pkg: pkg('afraniocaires') })[0], /repository\.url/)
  })

  it('rejects a version without changelog content', () => {
    assert.match(checkPackage({ ...base, pkg: pkg('AfranioCaires', '1.2.0') })[0], /1\.2\.0/)
  })
})

describe('checkRelease', () => {
  it('accepts a documented release', () => {
    assert.deepEqual(checkRelease({ version: '1.1.0', changelog: changelog('', '- a') }), [])
  })

  it('rejects pending unreleased entries', () => {
    const input = { version: '1.1.0', changelog: changelog('\n- pending\n', '- a') }
    assert.match(checkRelease(input)[0], /Unreleased/)
  })

  it('requires a major version for breaking changes', () => {
    const breaking = '### Breaking\n\n- a'
    const minor = { version: '1.1.0', changelog: changelog('', breaking) }
    const major = { version: '2.0.0', changelog: changelog('', breaking, '2.0.0') }
    assert.match(checkRelease(minor)[0], /new major after 1\.0\.5/)
    assert.deepEqual(checkRelease(major), [])
  })
})

describe('versions', () => {
  it('orders numerically and puts prereleases first', () => {
    const sorted = ['1.10.0', '1.9.0', '2.0.0', '2.0.0-beta.1'].toSorted(compareVersions)
    assert.deepEqual(sorted, ['1.9.0', '1.10.0', '2.0.0-beta.1', '2.0.0'])
  })

  it('only moves latest forward', () => {
    assert.equal(distTag('2.0.0', '1.0.5'), 'latest')
    assert.equal(distTag('1.0.6', '2.0.0'), 'latest-1')
    assert.equal(distTag('2.0.0-beta.1', '1.0.5'), 'next')
    assert.equal(distTag('1.0.0', undefined), 'latest')
  })
})
