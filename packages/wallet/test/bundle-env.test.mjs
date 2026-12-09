import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const packageDir = fileURLToPath(new URL('..', import.meta.url))
const nodeSentinel = 'node-secret-sentinel-7f3a'
const walletSentinel = 'wallet-secret-sentinel-9c2b'

async function filesIn(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map((entry) => {
      const full = join(dir, entry.name)
      return entry.isDirectory() ? filesIn(full) : [full]
    }),
  )
  return nested.flat()
}

async function viteBin() {
  const candidates = [
    fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)),
    fileURLToPath(new URL('../../../node_modules/vite/bin/vite.js', import.meta.url)),
  ]
  for (const candidate of candidates) {
    try {
      await stat(candidate)
      return candidate
    } catch {
      // try the next install location
    }
  }
  throw new Error('vite is not installed')
}

describe('browser bundle', () => {
  it('does not inline NODE_ or WALLET_ server variables', async () => {
    const bin = await viteBin()
    const outDir = await mkdtemp(join(tmpdir(), 'wallet-bundle-'))
    try {
      await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [bin, 'build', '--outDir', outDir, '--emptyOutDir'], {
          cwd: packageDir,
          env: {
            ...process.env,
            NODE_AUTH_TOKEN: nodeSentinel,
            WALLET_DB_PASSWORD: walletSentinel,
          },
        })
        let output = ''
        child.stdout.on('data', (chunk) => {
          output += String(chunk)
        })
        child.stderr.on('data', (chunk) => {
          output += String(chunk)
        })
        child.on('exit', (code) => {
          if (code === 0) resolve()
          else reject(new Error(output || `vite build exited ${code}`))
        })
      })
      const built = await filesIn(outDir)
      assert.ok(built.length > 0)
      for (const file of built) {
        const text = await readFile(file, 'utf8')
        assert.equal(text.includes(nodeSentinel), false)
        assert.equal(text.includes(walletSentinel), false)
      }
    } finally {
      await rm(outDir, { recursive: true, force: true })
    }
  })
})
