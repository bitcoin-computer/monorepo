import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import net from 'node:net'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const packageDir = fileURLToPath(new URL('..', import.meta.url))
const port = 18033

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
      resolve({ status: Number(head.split(' ')[1]), body })
    })
    socket.on('error', reject)
  })
}

describe('serve', () => {
  let child

  before(async () => {
    child = spawn(
      process.execPath,
      ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'serve.mjs'],
      {
        cwd: packageDir,
        env: { ...process.env, WALLET_PORT: String(port) },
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

  it('answers a bad URL with 400 and keeps serving', async () => {
    const bad = await request('/%')
    assert.equal(bad.status, 400)
    assert.match(bad.body, /Bad request URL/)
    const again = await request('/')
    assert.ok(again.status >= 200)
    assert.equal(child.exitCode, null)
  })
})
