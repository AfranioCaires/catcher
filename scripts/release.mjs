/**
 * Release checks shared by CI and the publish workflow.
 *
 *   node scripts/release.mjs check          validate the package; stricter when the version is unreleased
 *   node scripts/release.mjs plan           same checks, then write `publish`, `version`, `dist_tag` and `latest`
 *   node scripts/release.mjs notes <ver>    print the changelog section of a version
 *   node scripts/release.mjs wait <ver>     wait until npm lists a version and serves its tarball
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const REGISTRY = 'https://registry.npmjs.org'
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/

function parse(version) {
  const match = VERSION.exec(version)
  if (!match) throw new Error(`Invalid version: ${version}`)
  return { numbers: match.slice(1, 4).map(Number), prerelease: match[4] }
}

/** Compares major.minor.patch; a prerelease sorts before its final version. */
export function compareVersions(a, b) {
  const [left, right] = [parse(a), parse(b)]
  for (let i = 0; i < 3; i++) {
    if (left.numbers[i] !== right.numbers[i]) return left.numbers[i] - right.numbers[i]
  }
  return Number(!left.prerelease) - Number(!right.prerelease)
}

/** Splits the changelog into `{ version, body }` entries, in file order. */
export function parseChangelog(markdown) {
  const sections = []
  for (const line of markdown.replaceAll('\r\n', '\n').split('\n')) {
    const heading = /^## \[([^\]]+)\]/.exec(line)
    if (heading) sections.push({ version: heading[1], lines: [] })
    else sections.at(-1)?.lines.push(line)
  }
  return sections.map(({ version, lines }) => ({ version, body: lines.join('\n').trim() }))
}

/** Rules that always apply, released or not. */
export function checkPackage({ pkg, changelog, repository }) {
  const problems = []
  const url = pkg.repository?.url
  const expected = `git+https://github.com/${repository}.git`
  if (repository && url !== expected) {
    problems.push(`repository.url must be "${expected}" (npm compares the casing), got "${url}"`)
  }
  if (!changelog.find(({ version }) => version === pkg.version)?.body) {
    problems.push(`CHANGELOG.md has no content for version ${pkg.version}`)
  }
  return problems
}

/** Rules for a version that is about to be released. */
export function checkRelease({ version, changelog }) {
  const problems = []
  if (changelog.find((section) => section.version === 'Unreleased')?.body) {
    problems.push(`Move the [Unreleased] entries into [${version}]: this code would ship with them`)
  }

  const body = changelog.find((section) => section.version === version)?.body ?? ''
  const previous = changelog
    .map((section) => section.version)
    .filter((other) => VERSION.test(other) && compareVersions(other, version) < 0)
    .toSorted(compareVersions)
    .at(-1)
  const major = (value) => parse(value).numbers[0]
  if (/^### Breaking/m.test(body) && previous && major(version) === major(previous)) {
    problems.push(`${version} has a "Breaking" section, so it needs a new major after ${previous}`)
  }
  return problems
}

/** Keeps prereleases and maintenance versions from replacing `latest`. */
export function distTag(version, latest) {
  const { numbers, prerelease } = parse(version)
  if (prerelease) return 'next'
  return latest && compareVersions(version, latest) < 0 ? `latest-${numbers[0]}` : 'latest'
}

async function fetchPackage(name) {
  const url = `${REGISTRY}/${name.replace('/', '%2f')}?t=${Date.now()}`
  const response = await fetch(url, { headers: { 'cache-control': 'no-cache' } })
  if (response.status === 404) return { versions: {}, 'dist-tags': {} }
  if (!response.ok) throw new Error(`npm registry answered ${response.status}`)
  return response.json()
}

/** npm lists a version shortly before its tarball can be downloaded. */
async function isInstallable(name, version) {
  const tarball = (await fetchPackage(name)).versions[version]?.dist.tarball
  return Boolean(tarball) && (await fetch(tarball, { method: 'HEAD' })).ok
}

function tagExists(version) {
  const args = ['ls-remote', '--tags', 'origin', `refs/tags/v${version}`]
  return execFileSync('git', args, { encoding: 'utf8' }).trim() !== ''
}

async function main([command, argument]) {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const pkg = JSON.parse(read('../packages/catcher/package.json'))
  const changelog = parseChangelog(read('../CHANGELOG.md'))

  if (command === 'notes') {
    const body = changelog.find((section) => section.version === argument)?.body
    if (!body) throw new Error(`CHANGELOG.md has no content for version ${argument}`)
    console.log(body)
    return
  }

  if (command === 'wait') {
    const deadline = Date.now() + 20 * 60_000
    while (Date.now() < deadline) {
      // A registry hiccup must not end the wait.
      const ready = await isInstallable(pkg.name, argument).catch((error) => {
        console.warn(error.message)
      })
      if (ready) return
      console.log(`Waiting for ${pkg.name}@${argument}...`)
      await sleep(15_000)
    }
    throw new Error(`${pkg.name}@${argument} was not installable from npm in 20 minutes`)
  }

  if (command !== 'check' && command !== 'plan') throw new Error(`Unknown command: ${command}`)

  const { version } = pkg
  const published = await fetchPackage(pkg.name)
  // npm can take minutes to list an accepted version, so an existing tag also counts as released.
  const released = Boolean(published.versions[version]) || tagExists(version)
  const problems = checkPackage({ pkg, changelog, repository: process.env.GITHUB_REPOSITORY })
  if (!released) problems.push(...checkRelease({ version, changelog }))
  if (problems.length > 0) throw new Error(problems.join('\n'))

  const tag = distTag(version, published['dist-tags'].latest)
  console.log(
    released ? `${version} is already released.` : `${version} is ready for npm tag "${tag}".`,
  )
  if (command === 'plan' && process.env.GITHUB_OUTPUT) {
    const outputs = { publish: !released, version, dist_tag: tag, latest: tag === 'latest' }
    const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}\n`)
    appendFileSync(process.env.GITHUB_OUTPUT, lines.join(''))
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    for (const line of error.message.split('\n')) console.error(`::error::${line}`)
    process.exitCode = 1
  })
}
