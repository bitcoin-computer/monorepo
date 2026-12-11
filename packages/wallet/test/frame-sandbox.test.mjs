import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const packageDir = fileURLToPath(new URL('..', import.meta.url))
const port = 18034

const page = `<!doctype html>
<html><body>
<script src="/probe.js"></script>
</body></html>
`
const probe = `document.body.dataset.origin = self.origin
try {
  localStorage.setItem('bc-probe', '1')
  document.body.dataset.storage = 'open'
} catch (e) {
  document.body.dataset.storage = 'blocked'
}
`

describe('sandboxed frame', () => {
  let child
  let dir
  let browser

  before(async () => {
    let puppeteer
    try {
      puppeteer = await import('puppeteer')
    } catch {
      return
    }
    const executable = puppeteer.executablePath()
    if (!existsSync(executable)) return
    dir = await mkdtemp(path.join(tmpdir(), 'bc-frame-'))
    await writeFile(path.join(dir, 'frame.html'), page)
    await writeFile(path.join(dir, 'probe.js'), probe)
    child = spawn(
      process.execPath,
      ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'serve.mjs'],
      {
        cwd: packageDir,
        env: {
          ...process.env,
          WALLET_PORT: String(port),
          WALLET_DIST: dir,
          WALLET_ORIGIN: `http://127.0.0.1:${port}`,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('serve did not start')), 10000)
      child.stdout.on('data', (chunk) => {
        if (String(chunk).includes('listening')) {
          clearTimeout(timer)
          resolve()
        }
      })
      child.on('exit', (code) => {
        clearTimeout(timer)
        reject(new Error(`serve exited ${code}`))
      })
    })
    browser = await puppeteer.launch({ headless: true, executablePath: executable })
  })

  after(async () => {
    if (browser) await browser.close()
    if (child) child.kill()
    if (dir) await rm(dir, { recursive: true, force: true })
  })

  it('opened directly has a null origin and cannot read wallet storage', async (t) => {
    if (!browser) {
      t.skip('puppeteer Chrome is not available')
      return
    }
    const page = await browser.newPage()
    const response = await page.goto(`http://127.0.0.1:${port}/frame.html`)
    const csp = response.headers()['content-security-policy'] || ''
    assert.equal(csp.includes('sandbox allow-scripts'), true)
    const state = await page.$eval('body', (body) => ({
      origin: body.dataset.origin,
      storage: body.dataset.storage,
    }))
    assert.equal(state.origin, 'null')
    assert.equal(state.storage, 'blocked')
    await page.close()
  })
})
