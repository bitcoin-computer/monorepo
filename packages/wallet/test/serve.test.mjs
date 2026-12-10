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
      resolve({ status: Number(head.split(' ')[1]), body })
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
        env: { ...process.env, WALLET_PORT: String(port), SDN_LIST_FILE: listFile },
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
})
