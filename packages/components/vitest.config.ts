import { existsSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import path from 'path'

// The package and a parent install each have React. Point both at the copy that exists
// here: the monorepo root when that install is present, otherwise the workspace root.
function installed(name: string): string {
  const candidates = [
    path.resolve(__dirname, '../../node_modules', name),
    path.resolve(__dirname, '../../../node_modules', name),
    path.resolve(__dirname, 'node_modules', name),
  ]
  const found = candidates.find((dir) => existsSync(dir))
  if (!found) throw new Error(`${name} not found for component tests`)
  return found
}

const react = installed('react')
const reactDom = installed('react-dom')

export default defineConfig({
  resolve: {
    alias: [
      { find: /^react$/, replacement: react },
      { find: /^react\/jsx-runtime$/, replacement: path.join(react, 'jsx-runtime') },
      { find: /^react\/jsx-dev-runtime$/, replacement: path.join(react, 'jsx-dev-runtime') },
      { find: /^react-dom$/, replacement: reactDom },
      { find: /^react-dom\/client$/, replacement: path.join(reactDom, 'client') },
    ],
  },
})
