import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import net from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const packageDir = fileURLToPath(new URL('..', import.meta.url))
const port = 18033

function request(requestPath, requestPort = port) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(requestPort, '127.0.0.1', () => {
      socket.write(`GET ${requestPath} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`)
    })
    let data = ''
    socket.on('data', (chunk) => {
      data += chunk.toString()
    })
    socket.on('end', () => {
      const [head, body = ''] = data.split('\r\n\r\n')
      const lines = head.split('\r\n')
      const headers = {}
      for (const line of lines.slice(1)) {
        const index = line.indexOf(':')
        if (index > 0) headers[line.slice(0, index).toLowerCase()] = line.slice(index + 1).trim()
      }
      resolve({ status: Number(lines[0].split(' ')[1]), body, headers })
    })
    socket.on('error', reject)
  })
}

describe('serve', () => {
  let child
  let dir
  let listFile

  before(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'wallet-serve-'))
    listFile = path.join(dir, 'sdn-list.json')
    await writeFile(listFile, '{"ok":true}\n')
    child = spawn(
      process.execPath,
      ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'serve.mjs'],
      {
        cwd: packageDir,
        env: {
          ...process.env,
          WALLET_PORT: String(port),
          WALLET_ORIGIN: `http://localhost:${port}`,
          SDN_LIST_FILE: listFile,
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
  })

  after(async () => {
    child.kill()
    await rm(dir, { recursive: true, force: true })
  })

  it('answers a bad URL with 400 and keeps serving', async () => {
    const bad = await request('/%')
    assert.equal(bad.status, 400)
    assert.match(bad.body, /Bad request URL/)
    const again = await request('/')
    assert.ok(again.status >= 200)
    assert.equal(child.exitCode, null)
  })

  it('serves /sdn-list.json from SDN_LIST_FILE', async () => {
    const listed = await request('/sdn-list.json')
    assert.equal(listed.status, 200)
    assert.match(listed.body, /"ok":true/)
  })
})

describe('serve without a sanctions list', () => {
  const missingPort = 18034
  let child

  before(async () => {
    child = spawn(
      process.execPath,
      ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'serve.mjs'],
      {
        cwd: packageDir,
        env: {
          ...process.env,
          WALLET_PORT: String(missingPort),
          WALLET_ORIGIN: `http://localhost:${missingPort}`,
          SDN_LIST_FILE: path.join(packageDir, 'no-such-sdn-list.json'),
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
  })

  after(() => {
    child.kill()
  })

  it('answers a missing list with 404', async () => {
    const missing = await request('/sdn-list.json', missingPort)
    assert.equal(missing.status, 404)
  })

  it('sets the frame CSP header and keeps unsafe-eval off the key page', async () => {
    const frame = await request('/frame.html', missingPort)
    assert.equal(frame.headers['content-security-policy'].includes('sandbox allow-scripts'), true)
    assert.equal(frame.headers['content-security-policy'].includes('unsafe-eval'), true)
    assert.equal(
      frame.headers['content-security-policy'].includes(`frame-ancestors http://localhost:${missingPort}`),
      true,
    )
    assert.equal(frame.headers['access-control-allow-origin'], '*')
    assert.equal(frame.headers['cross-origin-resource-policy'], 'cross-origin')
    assert.equal(frame.headers['cross-origin-embedder-policy'], 'require-corp')
    assert.equal(frame.headers['cross-origin-opener-policy'], undefined)
    const key = await request('/config.js', missingPort)
    assert.equal(key.headers['content-security-policy'].includes('unsafe-eval'), false)
    assert.equal(key.headers['content-security-policy'].includes('sandbox'), false)
    assert.equal(key.headers['content-security-policy'].includes('report-uri'), false)
    assert.equal(
      key.headers['content-security-policy'].includes(`frame-src http://localhost:${missingPort}`),
      true,
    )
    assert.equal(key.headers['cross-origin-embedder-policy'], 'require-corp')
    assert.equal(key.headers['cross-origin-opener-policy'], 'same-origin')
  })
})
