/// <reference types="vite/client" />

import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import fs from 'node:fs'
import path from 'path'
import {
  DEFAULT_PORT,
  configFrom,
  contentSecurityPolicy,
  frameContentSecurityPolicy,
  isFramePath,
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
    csp: contentSecurityPolicy(config),
    frameCsp: frameContentSecurityPolicy(config),
  }
}

/** CSP is per request. The frame page is the only document allowed to eval. */
function cspPlugin(keyCsp: string, frameCsp: string): Plugin {
  const apply: Connect.NextHandleFunction = (req, res, next) => {
    const url = req.url || '/'
    const frame = isFramePath(url)
    res.setHeader('Content-Security-Policy', frame ? frameCsp : keyCsp)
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
  const { port, config, csp, frameCsp } = walletConfig(mode, env)
  return {
    plugins: [
      cspPlugin(csp, frameCsp),
      sdnList(listFile),
      react(),
      tailwindcss(),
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
      alias: [
        {
          find: '@bitcoin-computer/lib',
          replacement: path.resolve(__dirname, '../lib/dist/bc-lib.browser.min.mjs'),
        },
        { find: /^@\//, replacement: `${path.resolve(__dirname, 'src')}/` },
      ],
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
