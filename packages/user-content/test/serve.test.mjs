import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import net from 'node:net'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const packageDir = fileURLToPath(new URL('..', import.meta.url))
const port = 18040

function request(path) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1', () => {
      socket.write(`GET ${path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`)
    })
    let data = ''
    socket.on('data', (chunk) => {
      data += chunk.toString()
    })
    socket.on('end', () => {
      const [head, body = ''] = data.split('\r\n\r\n')
      const headers = Object.fromEntries(
        head
          .split('\r\n')
          .slice(1)
          .map((line) => {
            const index = line.indexOf(':')
            return [line.slice(0, index).toLowerCase(), line.slice(index + 1).trim()]
          }),
      )
      resolve({ status: Number(head.split(' ')[1]), headers, body })
    })
    socket.on('error', reject)
  })
}

describe('user-content server', () => {
  /** @type {import('node:child_process').ChildProcess} */
  let child

  before(async () => {
    child = spawn(process.execPath, ['serve.mjs'], {
      cwd: packageDir,
      env: {
        ...process.env,
        PORT: String(port),
        USER_CONTENT_ORIGIN: 'http://127.0.0.1:' + port,
        WALLET_ORIGIN: 'https://wallet.example',
        EMBEDDER_ORIGINS: 'https://explorer.example https://wallet.example',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('user-content server did not start')), 10000)
      child.stdout?.on('data', (chunk) => {
        if (String(chunk).includes('listening')) {
          clearTimeout(timer)
          resolve(undefined)
        }
      })
      child.on('exit', (code) => {
        clearTimeout(timer)
        reject(new Error(`user-content server exited ${code}`))
      })
    })
  })

  after(() => {
    child.kill()
  })

  it('serves the sandbox with a CSP that does not frame the wallet', async () => {
    const page = await request('/sandbox.html')
    assert.equal(page.status, 200)
    const csp = page.headers['content-security-policy']
    assert.match(csp, /frame-src 'none'/)
    assert.match(csp, /sandbox allow-scripts/)
    assert.equal(csp.includes('navigate-to'), false)
    assert.match(csp, /frame-ancestors https:\/\/explorer\.example/)
    assert.equal(csp.includes('wallet.example'), false)
    assert.equal(page.headers['cross-origin-embedder-policy'], 'require-corp')
    assert.equal(page.headers['cross-origin-resource-policy'], 'cross-origin')
    assert.match(page.body, /content="https:\/\/wallet\.example"/)
    assert.match(page.body, /src="\/sandbox\.js"/)
    const script = await request('/sandbox.js')
    assert.equal(script.status, 200)
    const probe = await request('/parent-probe.html')
    assert.equal(probe.status, 200)
    assert.match(probe.headers['content-security-policy'], /frame-src 'self'/)
    assert.equal(probe.headers['content-security-policy'].includes('sandbox'), false)
    assert.equal(probe.headers['cross-origin-embedder-policy'], 'require-corp')
    assert.equal(probe.headers['content-security-policy'].includes('wallet.example'), false)
    assert.equal(child.exitCode, null)
  })

  it('answers a bad URL with 400 and keeps serving', async () => {
    const bad = await request('/%')
    assert.equal(bad.status, 400)
    const again = await request('/sandbox.css')
    assert.equal(again.status, 200)
    assert.equal(child.exitCode, null)
  })
})
