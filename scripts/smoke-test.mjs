/**
 * Installs the package in an empty project and uses it from ESM and CommonJS.
 *
 *   node scripts/smoke-test.mjs            pack and test the local build
 *   node scripts/smoke-test.mjs <version>  test a version published on npm
 */
import { execSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const packageDir = fileURLToPath(new URL('../packages/catcher', import.meta.url))
const { name } = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'))
const [version] = process.argv.slice(2)
const project = mkdtempSync(join(tmpdir(), 'catcher-smoke-'))

const usage = `
const assert = require('node:assert/strict')
const cjs = require('${name}')
import('${name}').then(async (esm) => {
  for (const key of Object.keys(cjs)) assert.ok(key in esm, 'missing ESM export: ' + key)
  for (const lib of [cjs, esm]) {
    assert.equal(lib.catchErrorSync(() => 1).unwrap(), 1)
    const failed = await lib.catchError(Promise.reject(new TypeError('no')), [TypeError])
    assert.ok(failed.isErr())
  }
})
`

try {
  let spec = `${name}@${version}`
  if (!version) {
    const output = execSync(`npm pack --json --pack-destination "${project}"`, {
      cwd: packageDir,
      encoding: 'utf8',
    })
    spec = `./${JSON.parse(output)[0].filename}`
  }
  writeFileSync(join(project, 'package.json'), '{ "private": true }')
  writeFileSync(join(project, 'usage.cjs'), usage)
  const options = { cwd: project, stdio: 'inherit' }
  const install = `npm install --ignore-scripts --no-audit --no-fund --prefer-online "${spec}"`
  // A new version reaches npm's servers at different times, so a first install may fail.
  for (let retries = version ? 5 : 0; ; retries--) {
    try {
      execSync(install, options)
      break
    } catch (error) {
      if (retries === 0) throw error
      await sleep(15_000)
    }
  }
  execSync('node usage.cjs', options)
  console.log(`${spec} works from ESM and CommonJS.`)
} finally {
  rmSync(project, { recursive: true, force: true })
}
