import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const packageDir = fileURLToPath(new URL('..', import.meta.url))

function filesUnder(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...filesUnder(full))
    else if (/\.(ts|tsx|mjs|js|html)$/.test(name) && !name.includes('.test.')) out.push(full)
  }
  return out
}

describe('wallet is not a user-content embedder', () => {
  it('does not frame the user-content origin', () => {
    const roots = [join(packageDir, 'src'), join(packageDir, 'serve.mjs')]
    const files = roots.flatMap((path) => (statSync(path).isDirectory() ? filesUnder(path) : [path]))
    for (const file of files) {
      const source = readFileSync(file, 'utf8')
      assert.equal(source.includes('UserContentFrame'), false, file)
      assert.equal(source.includes('USER_CONTENT_SANDBOX'), false, file)
      // The wallet's own encode frame is sandboxed. That iframe is not user content.
      if (source.includes('sandbox=')) {
        assert.equal(source.includes('/frame.html'), true, file)
      }
    }
  })
})
