/// <reference types="vite/client" />

import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import path from 'path'
import { createCompliancePlugin, envFlag } from '../components/src/compliance/plugin'

// Vite externalizes package imports while loading this file. The relative
// source import keeps the gate in @bitcoin-computer/components.
export default defineConfig(async ({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const datasetPath = env.VITE_GEO_DATASET
    ? path.resolve(process.cwd(), env.VITE_GEO_DATASET)
    : path.resolve(__dirname, '../components/data/blocked-ranges.txt.gz')
  return {
    plugins: [
      react(),
      await createCompliancePlugin({
        geoblock: envFlag(env.VITE_GEOBLOCK, mode === 'production'),
        datasetPath,
      }),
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
