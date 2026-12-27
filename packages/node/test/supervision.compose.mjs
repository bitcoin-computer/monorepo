// Run with node --test. Render configuration only, without starting a stack.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

test('sync reaps orphaned workers and leaves restart decisions to the supervisor', () => {
  const file = fileURLToPath(new URL('../docker-compose.yml', import.meta.url))
  const example = fileURLToPath(new URL('../chain-setup/LTC/regtest/.env.example', import.meta.url))
  const config = execFileSync(
    'docker',
    ['compose', '--env-file', example, '-f', file, 'config', '--format', 'json'],
    { env: { ...process.env, BCN_ENV_FILE: example }, encoding: 'utf8' },
  )
  const { sync } = JSON.parse(config).services
  assert.equal(sync.init, true)
  assert.deepEqual(sync.command, ['node', 'dist/bcn.supervise.mjs'])
  assert.equal(sync.restart, 'no')
  assert.equal(sync.stop_grace_period, '15s')
})
