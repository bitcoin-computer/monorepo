import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_PORT,
  REJECTED_PATH_POLICY,
  canonicalPathname,
  configFrom,
  contentSecurityPolicy,
  frameContentSecurityPolicy,
  isDrawerPathname,
  isFrameRequest,
  publicConfigScript,
} from './src/wallet-env.ts'

const here = fileURLToPath(new URL('.', import.meta.url))

function loadEnvFile(file) {
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

loadEnvFile(join(here, '.env'))

const root = process.env.WALLET_DIST || join(here, 'dist')
const listFile = process.env.SDN_LIST_FILE || resolve(here, '../node/sdn/sdn-list.json')
const port = Number(process.env.WALLET_PORT || process.env.VITE_PORT) || DEFAULT_PORT
const config = configFrom({
  env: process.env,
  pageOrigin: process.env.WALLET_ORIGIN || `http://localhost:${port}`,
  dev: false,
})
const pageCsp = contentSecurityPolicy(config)
const drawerCsp = contentSecurityPolicy(config, 'drawer')
const frameCsp = frameContentSecurityPolicy(config)
const script = publicConfigScript(config)
const frameFile = join(root, 'frame.html')

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
}

function fileFor(pathname) {
  const relative = pathname.replace(/^\/+/, '')
  const full = join(root, relative)
  if (full !== root && !full.startsWith(root + sep)) return undefined
  return full
}

function sameFile(left, right) {
  try {
    const a = statSync(left)
    const b = statSync(right)
    return a.isFile() && b.isFile() && a.dev === b.dev && a.ino === b.ino
  } catch {
    return false
  }
}

function writeHeaders(res, kind) {
  const policy =
    kind === 'frame'
      ? frameCsp
      : kind === 'drawer'
        ? drawerCsp
        : kind === 'rejected'
          ? REJECTED_PATH_POLICY
          : pageCsp
  res.setHeader('Content-Security-Policy', policy)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (kind === 'rejected') return
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
  // A COEP document can frame this page only when the frame also sends COEP.
  // COOP stays off the frame: same-origin would undo the sandbox.
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
  if (kind !== 'frame') res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
}

const server = createServer(async (req, res) => {
  const url = req.url || '/'
  let pathname
  try {
    pathname = canonicalPathname(url)
  } catch (error) {
    writeHeaders(res, 'rejected')
    res.statusCode = 400
    res.end(error instanceof Error ? error.message : 'Bad request URL')
    return
  }
  // CSP follows the file this path resolves to, not the raw spelling.
  let full = fileFor(pathname)
  const servesFrame = Boolean(full && sameFile(full, frameFile))
  if (servesFrame) full = frameFile
  const frame = servesFrame || isFrameRequest(pathname)
  const kind = frame ? 'frame' : isDrawerPathname(pathname) ? 'drawer' : 'page'
  writeHeaders(res, kind)
  if (pathname === '/config.js') {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(script)
    return
  }
  if (pathname === '/sdn-list.json' && (req.method === 'GET' || req.method === 'HEAD')) {
    let ready = false
    try {
      ready = statSync(listFile).isFile()
    } catch {
      ready = false
    }
    if (!ready) {
      res.statusCode = 404
      res.end('Not found')
      return
    }
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-cache')
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    try {
      res.end(await readFile(listFile))
    } catch {
      if (!res.headersSent) res.statusCode = 404
      res.end('Not found')
    }
    return
  }
  if (!full) {
    res.statusCode = 403
    res.end('Forbidden')
    return
  }
  // /frame.html/extra and other leftovers name the frame but are not the file.
  if (
    frame &&
    !servesFrame &&
    pathname !== '/frame.html' &&
    pathname !== '/frame' &&
    pathname !== '/frame/'
  ) {
    res.statusCode = 404
    res.end('Not found')
    return
  }
  const ext = extname(full)
  try {
    const data = await readFile(full)
    res.setHeader('Content-Type', types[ext] || 'application/octet-stream')
    res.end(data)
  } catch {
    if (frame || (ext && ext !== '.html')) {
      res.statusCode = 404
      res.end('Not found')
      return
    }
    try {
      const html = await readFile(join(root, 'index.html'))
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(html)
    } catch {
      res.statusCode = 500
      res.end('Build the wallet first: npm run build:prod')
    }
  }
})

server.listen(port, '0.0.0.0', () => {
  console.log(`wallet ${config.walletOrigin} listening on ${port}, node ${config.nodeUrl}`)
})
