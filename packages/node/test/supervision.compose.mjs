// Run with node --test. Render Compose and simulate Docker without starting a stack.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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

test('Docker startup is a one-shot operation scoped to the selected Compose project', (t) => {
  const unit = readFileSync(new URL('../scripts/bcn-sync-start@.service', import.meta.url), 'utf8')
  for (const line of [
    'After=docker.service',
    'WantedBy=docker.service',
    'Type=oneshot',
    'ExecStart=/usr/local/libexec/bcn-sync-start %i',
    'Restart=no',
  ])
    assert(unit.split('\n').includes(line))

  const dir = mkdtempSync(join(tmpdir(), 'sync-start-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const script = fileURLToPath(new URL('../scripts/bcn-sync-start.sh', import.meta.url))
  writeFileSync(
    join(dir, 'docker'),
    `#!/bin/sh
set -eu
case "$1 $2" in
  "container ls")
    [ "$*" = "container ls -aq --no-trunc --filter label=com.docker.compose.project=test-1 --filter label=com.docker.compose.service=sync --filter label=com.docker.compose.oneoff=False" ] || exit 2
    echo "$IDS" ;;
  "container inspect") echo "$STATE" ;;
  "container start") echo "$3" ;;
  *) exit 2 ;;
esac
`,
    { mode: 0o700 },
  )
  function run(state, ids = 'abc123') {
    return spawnSync('/bin/sh', [script, 'test-1'], {
      env: { PATH: dir, IDS: ids, STATE: state },
      encoding: 'utf8',
    })
  }
  for (const code of [0, 137, 143, 255]) {
    const result = run('no exited ' + code)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stdout, 'abc123\n')
  }
  assert.equal(run('no exited 0', 'def456').stdout, 'def456\n')
  assert.equal(run('no running 0').status, 0)
  assert.equal(run('no running 0').stdout, '')
  for (const [state, ids] of [
    ['no exited 78'],
    ['no exited 1'],
    ['always exited 0'],
    ['no created 0'],
    ['no exited 0', ''],
    ['no exited 0', 'abc123\ndef456'],
  ]) {
    const result = run(state, ids)
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
  }
})
