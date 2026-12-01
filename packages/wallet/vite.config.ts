/// <reference types="vite/client" />

import { defineConfig, loadEnv, type Connect } from 'vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import fs from 'node:fs'
import path from 'path'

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
  return {
    plugins: [
      sdnList(listFile),
      react(),
      nodePolyfills({
        globals: {
          Buffer: true,
          global: true,
        },
        protocolImports: true, // Polyfill modules like stream, crypto, etc.
      }),
    ],
    resolve: {
      alias: {
        // Alias for @bitcoin-computer/lib to browser-compatible version
        '@bitcoin-computer/lib': path.resolve(__dirname, '../lib/dist/bc-lib.browser.min.mjs'),
      },
    },
    server: {
      port: parseInt(env.VITE_PORT) || 3000, // Fallback port if env.VITE_PORT is undefined
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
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
