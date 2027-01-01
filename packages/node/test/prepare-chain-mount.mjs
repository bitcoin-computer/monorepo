import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const helper = fileURLToPath(new URL('../scripts/prepare-chain-mount.mjs', import.meta.url))

function fixture(t) {
  // Use the same physical package root that the child sees in process.cwd().
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'mount-test-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const data = join(root, 'chain-setup/LTC/regtest/blockchain-data')
  mkdirSync(join(data, '..'), { recursive: true })
  const src = join(root, 'custom file.conf')
  const dest = join(data, 'litecoin.conf')
  writeFileSync(src, 'unchanged')
  const volumes = [
    { type: 'bind', source: data, target: '/home/coin/.coin' },
    { type: 'bind', source: src, target: '/home/coin/.coin/litecoin.conf' },
  ]
  writeFileSync(join(root, 'docker'), '#!/bin/sh\ncat model.json\n', { mode: 0o700 })
  const run = (success = true) => {
    writeFileSync(join(root, 'model.json'), JSON.stringify({ services: { node: { volumes } } }))
    const result = spawnSync(process.execPath, [helper], {
      cwd: root,
      env: { PATH: root + ':/usr/bin:/bin' },
      encoding: 'utf8',
    })
    assert.ifError(result.error)
    assert.equal(result.status, success ? 0 : 1, result.stderr)
    return result.stderr
  }
  return { root, data, src, dest, volumes, run }
}

test('prepares an empty target and preserves the selected source and existing data', (t) => {
  const { run, src, dest } = fixture(t)
  run()
  run()
  assert.equal(readFileSync(dest).length, 0)
  writeFileSync(dest, 'existing')
  run()
  assert.equal(readFileSync(dest, 'utf8'), 'existing')
  assert.equal(readFileSync(src, 'utf8'), 'unchanged')
})

test('rejects missing config and data paths outside the chain tree', (t) => {
  const { run, src, root, volumes } = fixture(t)
  volumes[0].source = join(root, 'other/blockchain-data')
  run(false)
  volumes[0].source = join(root, 'chain-setup/LTC/regtest/blockchain-data')
  rmSync(src)
  run(false)
})

test('rejects symlinks and directories at the config target', (t) => {
  const { run, data, dest, src, root } = fixture(t)
  symlinkSync(root, data)
  run(false)
  unlinkSync(data)
  mkdirSync(data)
  symlinkSync(src, dest)
  run(false)
  unlinkSync(dest)
  mkdirSync(dest)
  run(false)
  assert.equal(readFileSync(src, 'utf8'), 'unchanged')
})

const linuxUser = process.platform === 'linux' && process.getuid() !== 0

test('restarts with a private chain directory on Linux', { skip: !linuxUser }, (t) => {
  const { run, data, dest, src } = fixture(t)
  run()
  writeFileSync(dest, 'existing')
  const before = statSync(dest)
  chmodSync(data, 0o000)
  try {
    assert.match(run(), /Docker must resolve the config mount/)
    assert.equal(statSync(data).mode & 0o777, 0)
    rmSync(src)
    run(false)
  } finally {
    chmodSync(data, 0o700)
  }
  assert.equal(statSync(dest).ino, before.ino)
  assert.equal(readFileSync(dest, 'utf8'), 'existing')
})

test('rejects a missing target in a searchable read-only directory', { skip: !linuxUser }, (t) => {
  const { run, data, dest } = fixture(t)
  run()
  rmSync(dest)
  chmodSync(data, 0o500)
  try {
    assert.match(run(false), /EACCES/)
  } finally {
    chmodSync(data, 0o700)
  }
})
