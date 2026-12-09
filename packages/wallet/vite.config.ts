/// <reference types="vite/client" />

import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import fs from 'node:fs'
import path from 'path'
import {
  DEFAULT_PORT,
  configFrom,
  contentSecurityPolicy,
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
  return { port, config, csp: contentSecurityPolicy(config) }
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
  const { port, config, csp } = walletConfig(mode, env)
  const headers = {
    'Content-Security-Policy': csp,
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
  }
  return {
    plugins: [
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
      host: '127.0.0.1',
      port,
      strictPort: true,
      headers,
    },
    preview: {
      host: '127.0.0.1',
      port,
      strictPort: true,
      headers,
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
