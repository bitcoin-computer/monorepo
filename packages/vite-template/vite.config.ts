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
        protocolImports: true, // Polyfill modules like stream, crypto, etc.
      }),
    ],
    esbuild: { target: 'es2022' },
    build: {
      target: 'es2022',
      minify: false,
    },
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
