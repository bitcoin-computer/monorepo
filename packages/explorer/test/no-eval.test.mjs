import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const src = fileURLToPath(new URL('../src', import.meta.url))

function sourceFiles(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full))
    else if (/\.(ts|tsx)$/.test(name) && !name.includes('.test.')) out.push(full)
  }
  return out
}

describe('explorer does not evaluate pasted code', () => {
  it('has no new Function under src', () => {
    const hits = sourceFiles(src).filter((file) => readFileSync(file, 'utf8').includes('new Function'))
    assert.deepEqual(hits, [])
  })
})
