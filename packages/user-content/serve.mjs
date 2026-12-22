import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { userContentCsp, withRefusedEmbedder } from './src/csp.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const root = join(here, 'public')
const port = Number(process.env.PORT || process.env.USER_CONTENT_PORT) || 1040

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
}

function fileFor(urlPath) {
  let decoded
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0])
  } catch {
    throw new Error('Bad request URL')
  }
  const relative = normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, '')
  const full = join(root, relative)
  if (full !== root && !full.startsWith(root + sep)) return undefined
  return full
}

const origin = process.env.USER_CONTENT_ORIGIN || `http://127.0.0.1:${port}`
const csp = userContentCsp({
  origin,
  embedders: process.env.EMBEDDER_ORIGINS,
  walletOrigin: process.env.WALLET_ORIGIN,
})

function policyFor(urlPath) {
  const path = (urlPath || '/').split('?')[0]
  // The probe page is the test parent. It has to frame sandbox.html on this host.
  // frame-src stays 'self', so the page still cannot frame the wallet.
  if (path === '/parent-probe.html') {
    return csp.replace("frame-src 'none'", "frame-src 'self'")
  }
  // An iframe without a sandbox attribute would otherwise run this document at the
  // real user-content origin. The CSP sandbox gives it an opaque origin instead.
  if (path === '/sandbox.html') return `${csp}; sandbox allow-scripts`
  return csp
}

const server = createServer(async (req, res) => {
  res.setHeader('Content-Security-Policy', policyFor(req.url || '/'))
  // Embedders such as the explorer send COEP require-corp. Without this header
  // Chrome refuses to frame sandbox.html.
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
  // Module scripts in the opaque frame are CORS requests from origin "null".
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'origin')
  const url = req.url || '/'
  let full
  try {
    full = fileFor(url)
  } catch (error) {
    res.statusCode = 400
    res.end(error instanceof Error ? error.message : 'Bad request URL')
    return
  }
  if (!full) {
    res.statusCode = 403
    res.end('Forbidden')
    return
  }
  const ext = extname(full)
  try {
    let data = await readFile(full)
    if (full === join(root, 'sandbox.html')) {
      const html = withRefusedEmbedder(data.toString('utf8'), process.env.WALLET_ORIGIN)
      data = Buffer.from(html)
    }
    res.setHeader('Content-Type', types[ext] || 'application/octet-stream')
    res.end(data)
  } catch {
    res.statusCode = 404
    const path = (url || '/').split('?')[0]
    res.end(
      path === '/'
        ? 'This host serves /sandbox.html for embedders. There is no page at /.'
        : 'Not found',
    )
  }
})

server.listen(port, '0.0.0.0', () => {
  const local = `http://127.0.0.1:${port}`
  const where = origin === local ? local : `${local} (public origin ${origin})`
  console.log(`user-content is listening on ${where}. Leave this terminal open while you use the explorer.`)
})
