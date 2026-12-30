// Docker Desktop can reject the nested config bind when its target is absent.
// Let Compose resolve the same env file, interpolation and paths used by up.
import { execFileSync } from 'node:child_process'
import { closeSync, lstatSync, mkdirSync, openSync, statSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'

const model = JSON.parse(
  execFileSync(
    'docker',
    ['compose', '-f', 'docker-compose.yml', ...process.argv.slice(2), 'config', '--format', 'json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
  ),
)
const binds = model.services.node.volumes.filter((v) => v.type === 'bind')
const data = binds.find((v) => basename(v.source) === 'blockchain-data')
const conf = binds.find((v) => data && dirname(v.target) === data.target)
const parts = data ? relative(process.cwd(), data.source).split(sep) : []
if (
  parts.length !== 4 ||
  parts[0] !== 'chain-setup' ||
  !parts.slice(1, 3).every((s) => /^[a-z0-9_-]+$/i.test(s)) ||
  !conf ||
  !/^[a-z0-9_-]+\.conf$/i.test(basename(conf.target)) ||
  !statSync(conf.source).isFile()
) {
  throw new Error('Expected chain data and an existing chain configuration file')
}

let directory = process.cwd()
for (const part of parts) {
  directory = join(directory, part)
  if (part === 'blockchain-data') {
    try {
      mkdirSync(directory)
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
  }
  if (!lstatSync(directory).isDirectory()) throw new Error('Unsafe chain directory ' + directory)
}

const target = join(directory, basename(conf.target))
try {
  closeSync(openSync(target, 'wx', 0o600))
} catch (error) {
  if (error.code !== 'EEXIST') throw error
  if (!lstatSync(target).isFile()) throw new Error('Unsafe chain config target ' + target)
}
