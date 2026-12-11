import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))

function filesUnder(path) {
  if (!statSync(path).isDirectory()) return [path]
  const out = []
  for (const name of readdirSync(path)) {
    if (name === 'node_modules' || name === 'dist' || name === 'built') continue
    const full = join(path, name)
    if (statSync(full).isDirectory()) out.push(...filesUnder(full))
    else out.push(full)
  }
  return out
}

describe('official user-content name', () => {
  it('is not hard-coded outside the stack example env and its notes', () => {
    const roots = [
      fileURLToPath(new URL('..', import.meta.url)),
      fileURLToPath(new URL('../../components/src/user-content/', import.meta.url)),
      fileURLToPath(new URL('../../explorer/src/components/playground/', import.meta.url)),
      fileURLToPath(new URL('../../wallet/src/wallet-env.ts', import.meta.url)),
      fileURLToPath(new URL('../../../../stack/docker-compose.yml', import.meta.url)),
    ]
    for (const root of roots) {
      for (const file of filesUnder(root)) {
        if (file.endsWith(`${join('test', 'no-official-name.test.mjs')}`)) continue
        const source = readFileSync(file, 'utf8')
        assert.equal(source.includes('bcusercontent.io'), false, file)
      }
    }
    const example = readFileSync(fileURLToPath(new URL('../../../../stack/.env.example', import.meta.url)), 'utf8')
    assert.match(example, /^USER_CONTENT_ORIGIN=https:\/\/bcusercontent\.io$/m)
    assert.equal(here.includes('bcusercontent.io'), false)
  })
})
