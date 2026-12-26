/// <reference types="vite/client" />

import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import path from 'path'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [
      react(),
      tailwindcss(),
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
      port: parseInt(env.VITE_PORT) || 3000,
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
      },
    },
    optimizeDeps: {
      exclude: ['@bitcoin-computer/chess-contracts'],
      esbuildOptions: {
        define: {
          global: 'globalThis',
        },
      },
    },
  }
})
