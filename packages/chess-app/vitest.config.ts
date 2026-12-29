/// <reference types="vitest" />
/// <reference types="vite/client" />

import { defineConfig } from 'vitest/config'
import baseConfig from './vite.config'
import path from 'path'
import fs from 'fs'

function getAliasPath() {
  const monorepoPath = path.resolve(__dirname, '../lib/dist/bc-lib.browser.min.mjs')
  const standalonePath = path.resolve(
    __dirname,
    './node_modules/@bitcoin-computer/lib/dist/bc-lib.browser.min.mjs',
  )
  return fs.existsSync(monorepoPath) ? monorepoPath : standalonePath
}

function packageRoot(name: string) {
  const candidates = [
    path.resolve(__dirname, '../../node_modules', name),
    path.resolve(__dirname, 'node_modules', name),
  ]
  const found = candidates.find((dir) => fs.existsSync(path.join(dir, 'package.json')))
  if (!found) throw new Error(`Cannot find ${name}`)
  return found
}

export default defineConfig(({ mode }) => {
  // Load the base Vite configuration
  const base = baseConfig({ mode, command: 'serve' })

  // The app and @bitcoin-computer/components each install React. Tests need one copy.
  const reactRoot = packageRoot('react')
  const reactDomRoot = packageRoot('react-dom')
  const baseResolve = base.resolve ?? {}
  const baseAlias = baseResolve.alias
  const aliasList = (Array.isArray(baseAlias) ? baseAlias : []).filter((item) => {
    return !(item && typeof item === 'object' && 'find' in item && item.find === '@bitcoin-computer/lib')
  })

  return {
    ...base,
    resolve: {
      ...baseResolve,
      dedupe: ['react', 'react-dom'],
      alias: [
        ...aliasList,
        { find: '@bitcoin-computer/lib', replacement: getAliasPath() },
        { find: 'buffer', replacement: 'buffer' },
        { find: 'crypto', replacement: 'crypto-browserify/index.js' },
        { find: /^react$/, replacement: reactRoot },
        { find: /^react\/jsx-runtime$/, replacement: path.join(reactRoot, 'jsx-runtime.js') },
        {
          find: /^react\/jsx-dev-runtime$/,
          replacement: path.join(reactRoot, 'jsx-dev-runtime.js'),
        },
        { find: /^react-dom$/, replacement: reactDomRoot },
        { find: /^react-dom\/client$/, replacement: path.join(reactDomRoot, 'client.js') },
      ],
    },
    test: {
      globals: true,
      include: ['src/**/*.test.tsx'],
      environment: './src/testEnvironment.ts',
      setupFiles: ['./src/setupTests.ts'],
    },
  }
})
