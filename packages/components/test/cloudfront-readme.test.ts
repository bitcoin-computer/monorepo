import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '../../..')
const readmePath = join(here, '../cloudfront/README.md')
const realArn = 'arn:aws:cloudfront::111122223333:function/bc-residency-geoblock'
const shells = ['bash', 'zsh'] as const
const tmpNames = [
  'bc-dist.json',
  'bc-dist-config.json',
  'bc-bucket-policy.json',
  'bc-bucket-policy.err',
  'bc-bucket-policy-new.json',
  'bc-dist-after.json',
  'bc-geoblock-event.json',
]

const saved = new Map<string, string | null>()
const work = mkdtempSync(join(tmpdir(), 'bc-cf-readme-'))
const bin = join(work, 'bin')
const logPath = join(work, 'aws.log')
const statePath = join(work, 'aws-state.json')

function bashBlocks(source: string): string[] {
  return [...source.matchAll(/```bash\n([\s\S]*?)```/g)].map((match) => match[1])
}

const readme = readFileSync(readmePath, 'utf8')
const blocks = bashBlocks(readme)
const once = blocks.find((block) => block.includes('create-function'))
const perDistribution = blocks.find((block) =>
  block.includes('rm -f /tmp/bc-dist.json /tmp/bc-dist-config.json'),
)
const bucket = blocks.find((block) => block.includes('update-distribution'))

type Update = { op: 'update'; id: string; etag: string; config: string }

function resetLog() {
  writeFileSync(logPath, '')
  writeFileSync(statePath, JSON.stringify({ fetches: {} }))
}

function updates(): Update[] {
  return readFileSync(logPath, 'utf8')
    .split('\n')
    .filter((line) => line.includes('"op":"update"'))
    .map((line) => JSON.parse(line) as Update)
}

function run(shell: string, script: string, extra: Record<string, string> = {}) {
  return spawnSync(shell, ['-c', script], {
    cwd: repo,
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${bin}${delimiter}${process.env.PATH ?? ''}`,
      AWS_LOG: logPath,
      AWS_STATE: statePath,
      AWS_FAIL_FETCH: '',
      ...extra,
    },
  })
}

function expectPrepared(update: Update, id: string, n: number) {
  const config = JSON.parse(update.config) as {
    Comment: string
    DefaultCacheBehavior: { OriginRequestPolicyId: string; FunctionAssociations: { Items: { FunctionARN: string }[] } }
    CacheBehaviors: { Items: { PathPattern?: string; FunctionAssociations: { Items: { FunctionARN: string }[] } }[] }
  }
  const arns = [
    ...config.DefaultCacheBehavior.FunctionAssociations.Items,
    ...config.CacheBehaviors.Items.flatMap((item) => item.FunctionAssociations.Items),
  ].map((item) => item.FunctionARN)
  expect(update.id).toBe(id)
  expect(update.etag).toBe(`ETAG-${id}-${n}`)
  expect(config.Comment).toBe(`dist-${id}-${n}`)
  expect(config.DefaultCacheBehavior.OriginRequestPolicyId).toBe('live-policy')
  expect(arns).toContain(realArn)
  expect(arns).not.toContain('None')
  expect(config.CacheBehaviors.Items.some((item) => item.PathPattern === `/added-${id}-${n}`)).toBe(true)
}

describe('cloudfront README setup', () => {
  afterAll(() => {
    for (const name of tmpNames) {
      const path = join('/tmp', name)
      rmSync(path, { force: true })
      const previous = saved.get(name)
      if (previous != null) writeFileSync(path, previous)
    }
    rmSync(work, { recursive: true, force: true })
  })

  it('uses the function metadata ARN and splits account setup from each distribution', () => {
    expect(once).toBeTruthy()
    expect(perDistribution).toBeTruthy()
    expect(bucket).toBeTruthy()
    expect(readme).toContain("query 'FunctionSummary.FunctionMetadata.FunctionARN'")
    expect(readme).not.toContain("query 'FunctionSummary.FunctionARN'")
    expect(once).not.toContain('get-distribution-config')
    expect(perDistribution).toContain('rm -f /tmp/bc-dist.json /tmp/bc-dist-config.json')
    expect(bucket).toContain('BC_DIST_PREPARED')
  })

  it.each(shells)('applies only this run in %s', (shell) => {
    for (const name of tmpNames) {
      const path = join('/tmp', name)
      if (!saved.has(name)) saved.set(name, existsSync(path) ? readFileSync(path, 'utf8') : null)
      rmSync(path, { force: true })
    }
    resetLog()
    const first = run(shell, `${once}\n${perDistribution}\n${bucket}`)
    expect(first.status, first.stderr + first.stdout).toBe(0)
    const firstUpdates = updates()
    expect(firstUpdates).toHaveLength(1)
    expectPrepared(firstUpdates[0], 'E123EXAMPLE', 1)

    const again = run(shell, `${perDistribution}\n${bucket}`)
    expect(again.status, again.stderr + again.stdout).toBe(0)
    const againUpdates = updates()
    expect(againUpdates).toHaveLength(2)
    expectPrepared(againUpdates[1], 'E123EXAMPLE', 2)

    const secondId = perDistribution?.replace('DIST_ID=E123EXAMPLE', 'DIST_ID=E456EXAMPLE')
    const second = run(shell, `${secondId}\n${bucket}`)
    expect(second.status, second.stderr + second.stdout).toBe(0)
    const secondUpdates = updates()
    expect(secondUpdates).toHaveLength(3)
    expectPrepared(secondUpdates[2], 'E456EXAMPLE', 1)

    const beforeFailed = updates().length
    const failed = run(shell, `${perDistribution}\n${bucket}`, { AWS_FAIL_FETCH: '1' })
    expect(failed.status, failed.stderr + failed.stdout).toBe(0)
    expect(updates()).toHaveLength(beforeFailed)
    expect(existsSync('/tmp/bc-dist-config.json')).toBe(false)
  })

  function freshTmp() {
    for (const name of tmpNames) {
      const path = join('/tmp', name)
      if (!saved.has(name)) saved.set(name, existsSync(path) ? readFileSync(path, 'utf8') : null)
      rmSync(path, { force: true })
    }
    resetLog()
  }

  it.each(shells)('prepare stops on a legacy behavior with no cache policy in %s', (shell) => {
    freshTmp()
    const result = run(shell, `${perDistribution}\n${bucket}`, { AWS_NO_CACHE_POLICY: '1' })
    expect(result.stderr, result.stdout).toContain('no cache policy')
    expect(result.stderr).toContain('run prepare again')
    expect(updates()).toHaveLength(0)
    expect(existsSync('/tmp/bc-dist-config.json')).toBe(false)
  })

  it.each(shells)('prepare says an existing policy must keep the headers the behavior needs in %s', (shell) => {
    freshTmp()
    const result = run(shell, `${perDistribution}\n${bucket}`, { AWS_OTHER_POLICY: '1' })
    expect(result.stderr, result.stdout).toContain('cookies, query strings, or CORS headers')
    expect(result.stderr).toContain('own origin request policy')
    expect(result.stderr).toContain('nothing else you need')
    expect(updates()).toHaveLength(0)
    expect(existsSync('/tmp/bc-dist-config.json')).toBe(false)
  })

  it.each(shells)('adds /sdn-list.json ahead of an earlier json pattern in %s', (shell) => {
    freshTmp()
    const result = run(shell, `${perDistribution}\n${bucket}`, { AWS_STAR_JSON: '1' })
    expect(result.status, result.stderr + result.stdout).toBe(0)
    const applied = updates()
    expect(applied).toHaveLength(1)
    const config = JSON.parse(applied[0].config) as {
      CacheBehaviors: { Items: { PathPattern?: string }[] }
    }
    const patterns = config.CacheBehaviors.Items.map((item) => item.PathPattern)
    expect(patterns[0]).toBe('/sdn-list.json')
    expect(patterns.indexOf('/sdn-list.json')).toBeLessThan(patterns.indexOf('*.json'))
  })

  const recheck = blocks.find((block) => block.includes('bc-dist-after.json'))

  it('re-check does not pass a previous config file', () => {
    expect(recheck).toBeTruthy()
    expect(recheck).not.toContain('/tmp/bc-dist.json')
    expect(recheck).toContain('"$BUCKET"')
  })

  it.each(shells)('check fails when BUCKET is not the site origin bucket in %s', (shell) => {
    freshTmp()
    const script = `${perDistribution}
rm -f /tmp/bc-dist.json
jq -n --slurpfile c /tmp/bc-dist-config.json '{ETag:"X",DistributionConfig:$c[0]}' > /tmp/bc-dist-after.json
BUCKET=other-bucket
bash "$SCRIPT" check /tmp/bc-dist-after.json "$ARN" "$ORIGIN_POLICY_ID" "$OAC_ID" "$ORIGIN_ID" "$BUCKET"
`
    const result = run(shell, script)
    expect(result.status, result.stderr + result.stdout).not.toBe(0)
    expect(result.stdout).not.toContain('distribution check ok')
    expect(result.stderr).toContain('other-bucket')
    expect(result.stderr).toContain('your-site-bucket.s3.us-east-1.amazonaws.com')
    expect(existsSync('/tmp/bc-dist.json')).toBe(false)
  })

  it.each(shells)('check passes a correct config when the previous file is absent in %s', (shell) => {
    freshTmp()
    const script = `${perDistribution}
rm -f /tmp/bc-dist.json
jq -n --slurpfile c /tmp/bc-dist-config.json '{ETag:"X",DistributionConfig:$c[0]}' > /tmp/bc-dist-after.json
BUCKET=your-site-bucket
bash "$SCRIPT" check /tmp/bc-dist-after.json "$ARN" "$ORIGIN_POLICY_ID" "$OAC_ID" "$ORIGIN_ID" "$BUCKET"
`
    const result = run(shell, script)
    expect(result.status, result.stderr + result.stdout).toBe(0)
    expect(result.stdout).toContain('distribution check ok')
    expect(existsSync('/tmp/bc-dist.json')).toBe(false)
  })
})

mkdirSync(bin, { recursive: true })
writeFileSync(
  join(bin, 'aws'),
  `#!/usr/bin/env node
const fs = require('fs')
const args = process.argv.slice(2)
const log = process.env.AWS_LOG
const statePath = process.env.AWS_STATE
fs.appendFileSync(log, JSON.stringify({ argv: args }) + '\\n')
function flag(name) {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] || '' : ''
}
const query = flag('--query')
const text = args.join(' ')
if (text.includes('describe-function')) {
  if (flag('--stage') === 'LIVE') {
    process.stdout.write(query === 'FunctionSummary.FunctionMetadata.FunctionARN'
      ? 'arn:aws:cloudfront::111122223333:function/bc-residency-geoblock\\n'
      : 'None\\n')
  } else {
    process.stdout.write('ETAGDEV\\n')
  }
  process.exit(0)
}
if (text.includes('list-origin-request-policies')) {
  process.stdout.write(query.includes('bc-residency-viewer-region') ? 'live-policy\\n' : 'None\\n')
  process.exit(0)
}
if (text.includes('list-origin-access-controls')) {
  process.stdout.write(query.includes('bc-residency-oac') ? 'live-oac\\n' : 'None\\n')
  process.exit(0)
}
if (text.includes('get-distribution-config')) {
  if (process.env.AWS_FAIL_FETCH === '1') process.exit(1)
  const id = flag('--id')
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'))
  const n = (state.fetches[id] || 0) + 1
  state.fetches[id] = n
  fs.writeFileSync(statePath, JSON.stringify(state))
  process.stdout.write(JSON.stringify({
    ETag: 'ETAG-' + id + '-' + n,
    DistributionConfig: {
      Comment: 'dist-' + id + '-' + n,
      Origins: { Quantity: 1, Items: [{
        Id: 'your-site-origin',
        DomainName: 'your-site-bucket.s3.us-east-1.amazonaws.com',
        S3OriginConfig: { OriginAccessIdentity: '' },
      }]},
      DefaultCacheBehavior: Object.assign({
        TargetOriginId: 'your-site-origin',
        ViewerProtocolPolicy: 'redirect-to-https',
        FunctionAssociations: { Quantity: 0 },
      }, process.env.AWS_NO_CACHE_POLICY === '1'
        ? { ForwardedValues: { QueryString: false, Cookies: { Forward: 'none' } } }
        : { CachePolicyId: 'keep-me' },
      process.env.AWS_OTHER_POLICY === '1' ? { OriginRequestPolicyId: 'cookies-and-cors' } : {}),
      CacheBehaviors: { Quantity: 1, Items: [{
        PathPattern: process.env.AWS_STAR_JSON === '1' ? '*.json' : '/added-' + id + '-' + n,
        TargetOriginId: 'your-site-origin',
        ViewerProtocolPolicy: 'redirect-to-https',
        CachePolicyId: 'keep-me',
        FunctionAssociations: { Quantity: 0 },
      }]},
    },
  }))
  process.exit(0)
}
if (text.includes('get-bucket-policy')) {
  process.stderr.write('An error occurred (NoSuchBucketPolicy) when calling the GetBucketPolicy operation\\n')
  process.exit(1)
}
if (text.includes('get-caller-identity')) {
  process.stdout.write('111122223333\\n')
  process.exit(0)
}
if (text.includes('update-distribution')) {
  const file = flag('--distribution-config').replace(/^file:\\/\\//, '')
  fs.appendFileSync(log, JSON.stringify({
    op: 'update',
    id: flag('--id'),
    etag: flag('--if-match'),
    config: fs.readFileSync(file, 'utf8'),
  }) + '\\n')
  process.exit(0)
}
if (text.includes('create-origin-request-policy')) {
  process.stdout.write('created-policy\\n')
  process.exit(0)
}
if (text.includes('create-origin-access-control')) {
  process.stdout.write('created-oac\\n')
  process.exit(0)
}
process.exit(0)
`,
  { mode: 0o755 },
)
writeFileSync(statePath, JSON.stringify({ fetches: {} }))
writeFileSync(logPath, '')
