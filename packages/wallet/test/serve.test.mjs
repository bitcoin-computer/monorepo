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
    assert.match(key.headers['content-security-policy'], /frame-ancestors 'none'/)
  })
})

describe('framing', () => {
  const framePort = 18036
  const ancestors = 'https://explorer.example http://localhost:1032'
  let child
  let dir

  before(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'wallet-frame-'))
    await writeFile(path.join(dir, 'index.html'), 'INDEX')
    await writeFile(path.join(dir, 'frame.html'), 'FRAME')
    child = spawn(
      process.execPath,
      ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'serve.mjs'],
      {
        cwd: packageDir,
        env: {
          ...process.env,
          WALLET_PORT: String(framePort),
          WALLET_ORIGIN: `http://127.0.0.1:${framePort}`,
          WALLET_DIST: dir,
          FRAME_ANCESTORS: ancestors,
          SDN_LIST_FILE: path.join(dir, 'no-such-sdn-list.json'),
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
      let stderr = ''
      child.stderr.on('data', (chunk) => {
        stderr += String(chunk)
      })
      child.on('exit', (code) => {
        clearTimeout(timer)
        reject(new Error(`serve exited ${code}: ${stderr}`))
      })
    })
  })

  after(async () => {
    child.kill()
    await rm(dir, { recursive: true, force: true })
  })

  it('frames only /drawer and /frame.html, and only with the configured origins', async () => {
    const page = await request('/', framePort)
    const send = await request('/send', framePort)
    assert.equal(page.body, 'INDEX')
    assert.equal(send.body, 'INDEX')
    assert.equal(page.headers['content-security-policy'], send.headers['content-security-policy'])
    assert.match(page.headers['content-security-policy'], /frame-ancestors 'none'/)
    assert.equal(page.headers['content-security-policy'].includes('sandbox'), false)
    assert.equal(page.headers['content-security-policy'].includes('explorer.example'), false)
    assert.equal(page.headers['content-security-policy'].includes('unsafe-eval'), false)

    const drawer = await request('/drawer', framePort)
    const drawerSlash = await request('/drawer/', framePort)
    assert.equal(drawer.body, 'INDEX')
    assert.equal(drawerSlash.headers['content-security-policy'], drawer.headers['content-security-policy'])
    assert.equal(drawer.headers['content-security-policy'].includes('sandbox'), false)
    assert.equal(drawer.headers['content-security-policy'].includes('unsafe-eval'), false)
    const drawerAncestors = drawer.headers['content-security-policy']
      .split('; ')
      .find((part) => part.startsWith('frame-ancestors '))
    assert.equal(drawerAncestors, `frame-ancestors ${ancestors}`)

    const config = await request('/config.js', framePort)
    assert.match(config.body, /"FRAME_ANCESTORS":"https:\/\/explorer\.example http:\/\/localhost:1032"/)
    assert.match(config.headers['content-security-policy'], /frame-ancestors 'none'/)

    const frame = await request('/frame.html', framePort)
    assert.equal(frame.status, 200)
    assert.equal(frame.body, 'FRAME')
    assert.equal(frame.headers['content-security-policy'].includes('sandbox allow-scripts'), true)
    assert.equal(frame.headers['content-security-policy'].includes('unsafe-eval'), true)
    assert.match(
      frame.headers['content-security-policy'],
      new RegExp(
        `frame-ancestors http://127\\.0\\.0\\.1:${framePort} https://explorer\\.example http://localhost:1032`,
      ),
    )
    assert.equal(frame.headers['cross-origin-opener-policy'], undefined)
  })

  it('serves every spelling of /frame.html with the sandbox policy', async () => {
    const pageCsp = (await request('/send', framePort)).headers['content-security-policy']
    const spellings = [
      '/frame.html',
      '//frame.html',
      '/%66rame.html',
      '/./frame.html',
      '/foo/../frame.html',
      '/frame.html/.',
      '/frame.html/',
      '/frame.html.',
      '/frame.html..',
      '/FRAME.HTML',
      '/frame.html%2e',
      '/%2e/frame.html',
    ]
    for (const spelling of spellings) {
      const res = await request(spelling, framePort)
      const csp = res.headers['content-security-policy']
      assert.equal(res.status, 200, spelling)
      assert.equal(res.body, 'FRAME', spelling)
      assert.equal(csp.includes('sandbox allow-scripts'), true, spelling)
      assert.notEqual(csp, pageCsp, spelling)
      assert.equal(csp.includes("frame-ancestors 'none'"), false, spelling)
    }
  })

  it('does not serve the wallet page for a frame path with an extra segment', async () => {
    const extra = await request('/frame.html/extra', framePort)
    assert.equal(extra.status, 404)
    assert.notEqual(extra.body, 'INDEX')
    assert.equal(extra.headers['content-security-policy'].includes('sandbox allow-scripts'), true)
    assert.equal(
      extra.headers['content-security-policy'].includes("frame-ancestors 'none'"),
      false,
    )
  })

  it('rejects malformed percent-encoding with 400 and not the wallet policy', async () => {
    const pageCsp = (await request('/', framePort)).headers['content-security-policy']
    for (const spelling of ['/%', '/%zz', '/frame.html%', '/%2', '/%g0']) {
      const res = await request(spelling, framePort)
      assert.equal(res.status, 400, spelling)
      assert.match(res.body, /Bad request URL/)
      assert.notEqual(res.headers['content-security-policy'], pageCsp, spelling)
      assert.equal(res.headers['content-security-policy'].includes("script-src 'self'"), false, spelling)
      assert.equal(res.headers['content-security-policy'].includes('sandbox'), false, spelling)
    }
    const again = await request('/frame.html', framePort)
    assert.equal(again.status, 200)
    assert.equal(again.body, 'FRAME')
    assert.equal(child.exitCode, null)
  })
})

describe('FRAME_ANCESTORS startup', () => {
  for (const entry of ['*', 'https:', 'https://*.example.com', 'https://example.com/path', "'self'"]) {
    it(`refuses to start when FRAME_ANCESTORS is ${entry}`, async () => {
      const child = spawn(
        process.execPath,
        ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'serve.mjs'],
        {
          cwd: packageDir,
          env: {
            ...process.env,
            WALLET_PORT: '18037',
            WALLET_ORIGIN: 'http://127.0.0.1:18037',
            FRAME_ANCESTORS: entry,
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      )
      let stderr = ''
      child.stderr.on('data', (chunk) => {
        stderr += String(chunk)
      })
      const code = await new Promise((resolve) => {
        const timer = setTimeout(() => {
          child.kill()
          resolve('timeout')
        }, 5000)
        child.on('exit', (exitCode) => {
          clearTimeout(timer)
          resolve(exitCode)
        })
      })
      assert.notEqual(code, 0)
      assert.notEqual(code, 'timeout')
      assert.match(stderr, /FRAME_ANCESTORS entry is not an exact origin/)
    })
  }
})
