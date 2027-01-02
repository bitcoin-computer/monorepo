/// <reference types="vite/client" />

import { defineConfig, loadEnv, type Plugin } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import path from 'path'
import { configFromEnv, publicAppConfigScript } from '../components/app-config.mjs'

function appConfigPlugin(env: Record<string, string>): Plugin {
  const source = publicAppConfigScript(configFromEnv(env))
  const serve: Plugin['configureServer'] = (server) => {
    server.middlewares.use((req, res, next) => {
      if (req.url?.split('?')[0] !== '/config.js') {
        next()
        return
      }
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(source)
    })
  }
  return { name: 'app-config', configureServer: serve, configurePreviewServer: serve }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [
      appConfigPlugin(env),
      react(),
      tailwindcss(),
      nodePolyfills({
        globals: {
          Buffer: true,
          global: true,
        },
        protocolImports: true, // Polyfill modules like stream, crypto, etc.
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
