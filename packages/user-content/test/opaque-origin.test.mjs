import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const packageDir = fileURLToPath(new URL('..', import.meta.url))
const port = 18041
const parentPort = 18042

function findChrome() {
  const candidates = [
    process.env.CHROME_BIN,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ].filter(Boolean)
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    try {
      const found = execFileSync('which', [name], { encoding: 'utf8' }).trim()
      if (found) return found
    } catch {
      // try the next name
    }
  }
  return undefined
}

const chromeBin = findChrome()

function startServer() {
  const child = spawn(process.execPath, ['serve.mjs'], {
    cwd: packageDir,
    env: { ...process.env, PORT: String(port), USER_CONTENT_ORIGIN: `http://127.0.0.1:${port}` },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const ready = new Promise((resolve, reject) => {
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
  return { child, ready }
}

function kill(child) {
  if (!child?.pid || child.killed) return
  try {
    process.kill(child.pid, 'SIGKILL')
  } catch {
    // already gone
  }
}

async function pageText(url) {
  const profile = mkdtempSync(join(tmpdir(), 'user-content-chrome-'))
  const chrome = spawn(
    chromeBin,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `--user-data-dir=${profile}`,
      '--remote-debugging-port=0',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  )
  try {
    const browserWs = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Chrome did not open a debugging port')), 10000)
      chrome.stderr?.on('data', (chunk) => {
        const match = String(chunk).match(/ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/\S+/)
        if (!match) return
        clearTimeout(timer)
        resolve(match[0])
      })
      chrome.on('exit', (code) => {
        clearTimeout(timer)
        reject(new Error(`Chrome exited ${code} before the debugging port opened`))
      })
    })
    const httpBase = browserWs.replace('ws://', 'http://').replace(/\/devtools\/browser\/.*$/, '')
    const opened = await fetch(`${httpBase}/json/new?${url}`, { method: 'PUT' })
    if (!opened.ok) throw new Error(`Chrome did not open the probe page (${opened.status})`)
    const page = await opened.json()
    const ws = new WebSocket(page.webSocketDebuggerUrl)
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Chrome debugger did not connect')), 5000)
        ws.addEventListener('open', () => {
          clearTimeout(timer)
          resolve(undefined)
        })
        ws.addEventListener('error', () => {
          clearTimeout(timer)
          reject(new Error('Chrome debugger failed'))
        })
      })
      return await readProbe(ws)
    } finally {
      ws.close()
    }
  } finally {
    kill(chrome)
  }
}

function devtools(ws) {
  let id = 0
  /** @type {Map<number, {resolve: (value: unknown) => void, reject: (error: Error) => void}>} */
  const pending = new Map()
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data))
    if (typeof message.id !== 'number') return
    const job = pending.get(message.id)
    if (!job) return
    pending.delete(message.id)
    if (message.error) job.reject(new Error(message.error.message || 'DevTools call failed'))
    else job.resolve(message.result)
  })
  return (method, params) =>
    new Promise((resolve, reject) => {
      const call = ++id
      const timer = setTimeout(() => {
        pending.delete(call)
        reject(new Error(`${method} timed out`))
      }, 5000)
      pending.set(call, {
        resolve: (value) => {
          clearTimeout(timer)
          resolve(value)
        },
        reject: (error) => {
          clearTimeout(timer)
          reject(error)
        },
      })
      ws.send(JSON.stringify({ id: call, method, params }))
    })
}

function coepParentHtml(frameUrl) {
  return `<!doctype html>
<html lang="en">
  <body>
    <pre id="out">pending</pre>
    <script>
      const frameUrl = ${JSON.stringify(frameUrl)}
      const report = {}
      function watch(name, sandbox) {
        const frame = document.createElement('iframe')
        if (sandbox) frame.setAttribute('sandbox', 'allow-scripts')
        frame.title = name
        window.addEventListener('message', (event) => {
          if (event.source !== frame.contentWindow) return
          report[name] = event.origin === 'null'
            ? event.data
            : { origin: event.origin, error: 'origin-not-opaque' }
          if (report.sandboxed && report.bare) {
            document.getElementById('out').textContent = JSON.stringify(report)
          }
        })
        frame.src = frameUrl
        document.body.append(frame)
      }
      watch('sandboxed', true)
      watch('bare', false)
    </script>
  </body>
</html>`
}

function startCoepParent(frameUrl) {
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
    res.end(coepParentHtml(frameUrl))
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(parentPort, '127.0.0.1', () => resolve(server))
  })
}

async function readProbe(ws) {
  const call = devtools(ws)
  const expression = `(() => {
    const text = document.getElementById('out')?.textContent ?? ''
    return text && text !== 'pending' ? text : ''
  })()`
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const result = await call('Runtime.evaluate', { expression, returnByValue: true })
      const value = result?.result?.value
      if (typeof value === 'string' && value) return value
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      const retry =
        message.includes('Execution context was destroyed') ||
        message.includes('Cannot find default execution context')
      if (!retry) throw error
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Probe page did not report')
}

describe('opaque sandbox origin', () => {
  /** @type {import('node:child_process').ChildProcess} */
  let server
  /** @type {import('node:http').Server | undefined} */
  let parent

  before(async () => {
    const started = startServer()
    server = started.child
    await started.ready
    parent = await startCoepParent(`http://127.0.0.1:${port}/sandbox.html?probe=1`)
  })

  after(() => {
    kill(server)
    parent?.close()
  })

  it('gives the framed document an opaque origin that cannot read parent storage', { skip: chromeBin ? false : 'Chrome is not installed' }, async () => {
    const text = await pageText(`http://127.0.0.1:${port}/parent-probe.html`)
    assert.equal(typeof text, 'string')
    assert.match(text, /"origin":"null"/)
    assert.match(text, /"storage":"threw"/)
    assert.match(text, /"cookie":"threw"/)
    assert.equal(text.includes('do-not-leak'), false)
    assert.equal(text.includes('origin-not-opaque'), false)
  })

  it('frames sandbox.html from a parent that sends COEP require-corp', { skip: chromeBin ? false : 'Chrome is not installed' }, async () => {
    const text = await pageText(`http://127.0.0.1:${parentPort}/`)
    const report = JSON.parse(text)
    for (const name of ['sandboxed', 'bare']) {
      assert.equal(report[name].origin, 'null', name)
      assert.equal(report[name].storage, 'threw', name)
      assert.equal(report[name].cookie, 'threw', name)
      assert.equal(report[name].error, undefined, name)
    }
  })
})
