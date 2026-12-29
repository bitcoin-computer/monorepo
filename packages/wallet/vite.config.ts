/// <reference types="vite/client" />

import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import fs from 'node:fs'
import path from 'path'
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
} from './src/wallet-env'

function walletConfig(mode: string, env: Record<string, string>) {
  const dev = mode !== 'production'
  const port = Number(env.WALLET_PORT || env.VITE_PORT) || DEFAULT_PORT
  const config = configFrom({
    env,
    pageOrigin: `http://localhost:${port}`,
    dev,
  })
  return {
    port,
    config,
    pageCsp: contentSecurityPolicy(config),
    drawerCsp: contentSecurityPolicy(config, 'drawer'),
    frameCsp: frameContentSecurityPolicy(config),
  }
}

/** CSP is per request. Only /drawer and /frame.html may be framed. The frame page is the only document allowed to eval. */
function cspPlugin(pageCsp: string, drawerCsp: string, frameCsp: string): Plugin {
  const apply: Connect.NextHandleFunction = (req, res, next) => {
    const url = req.url || '/'
    let pathname: string
    try {
      pathname = canonicalPathname(url)
    } catch (error) {
      res.statusCode = 400
      res.setHeader('Content-Security-Policy', REJECTED_PATH_POLICY)
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.end(error instanceof Error ? error.message : 'Bad request URL')
      return
    }
    const frame = isFrameRequest(pathname)
    // An extra segment names the frame file but is not that file. Do not serve the wallet there.
    if (frame && pathname !== '/frame.html' && pathname !== '/frame' && pathname !== '/frame/') {
      res.statusCode = 404
      res.setHeader('Content-Security-Policy', frameCsp)
      res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.end('Not found')
      return
    }
    const query = url.includes('?') ? url.slice(url.indexOf('?')) : ''
    if (pathname === '/frame.html') req.url = `/frame.html${query}`
    const drawer = !frame && isDrawerPathname(pathname)
    res.setHeader('Content-Security-Policy', frame ? frameCsp : drawer ? drawerCsp : pageCsp)
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
    // COOP on the frame document undoes the sandbox. COEP stays so the key page can embed it.
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
    if (!frame) res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    next()
  }
  return {
    name: 'wallet-csp',
    configureServer(server) {
      server.middlewares.use(apply)
    },
    configurePreviewServer(server) {
      server.middlewares.use(apply)
    },
  }
}

function configScriptPlugin(source: string): Plugin {
  const serve: Plugin['configureServer'] = (server) => {
    server.middlewares.use((req, res, next) => {
      const url = req.url?.split('?')[0]
      if (url !== '/config.js') {
        next()
        return
      }
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(source)
    })
  }
  return {
    name: 'wallet-config',
    configureServer: serve,
    configurePreviewServer: serve,
  }
}

/** Serves /sdn-list.json from outside dist, so a rebuild does not delete the list. */
function sdnList(listFile: string) {
  const attach = (middlewares: Connect.Server) => {
    middlewares.use('/sdn-list.json', (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next()
        return
      }
      try {
        if (!fs.statSync(listFile).isFile()) {
          next()
          return
        }
      } catch {
        next()
        return
      }
      res.setHeader('Content-Type', 'application/json')
      res.setHeader('Cache-Control', 'no-cache')
      fs.createReadStream(listFile).pipe(res)
    })
  }
  return {
    name: 'sdn-list',
    configureServer(server: { middlewares: Connect.Server }) {
      attach(server.middlewares)
    },
    configurePreviewServer(server: { middlewares: Connect.Server }) {
      attach(server.middlewares)
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const listFile = env.SDN_LIST_FILE || path.resolve(__dirname, '../node/sdn/sdn-list.json')
  const { port, config, pageCsp, drawerCsp, frameCsp } = walletConfig(mode, env)
  return {
    plugins: [
      cspPlugin(pageCsp, drawerCsp, frameCsp),
      sdnList(listFile),
      react(),
      configScriptPlugin(publicConfigScript(config)),
      nodePolyfills({
        globals: {
          Buffer: true,
          global: true,
        },
        protocolImports: true,
      }),
    ],
    resolve: {
      alias: {
        '@bitcoin-computer/lib': path.resolve(__dirname, '../lib/dist/bc-lib.browser.min.mjs'),
      },
    },
    server: {
      host: 'localhost',
      port,
      strictPort: true,
    },
    preview: {
      host: 'localhost',
      port,
      strictPort: true,
    },
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          frame: path.resolve(__dirname, 'frame.html'),
        },
      },
    },
    optimizeDeps: {
      esbuildOptions: {
        define: {
          global: 'globalThis',
        },
      },
    },
  }
})
