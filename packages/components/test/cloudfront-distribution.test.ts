import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const script = join(dirname(fileURLToPath(import.meta.url)), '../cloudfront/distribution.sh')
const arn = 'arn:aws:cloudfront::111122223333:function/bc-residency-geoblock'
const originPolicy = 'origin-policy'
const keptPolicy = 'already-there'
const oac = 'oac-id'
const cachingDisabled = '4135ea2d-6df8-44a3-9df3-4b5a84be39ad'

const dirs: string[] = []

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'bc-cf-'))
  dirs.push(dir)
  return dir
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop() as string, { recursive: true, force: true })
})

function write(dir: string, name: string, value: unknown) {
  const path = join(dir, name)
  writeFileSync(path, JSON.stringify(value))
  return path
}

function exec(args: string[]) {
  const result = spawnSync('bash', [script, ...args], { encoding: 'utf8' })
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  }
}

function behavior(extra: Record<string, unknown> = {}) {
  return {
    TargetOriginId: 'site',
    ViewerProtocolPolicy: 'redirect-to-https',
    CachePolicyId: 'keep-me',
    FunctionAssociations: { Quantity: 0 },
    ...extra,
  }
}

function distribution() {
  return {
    ETag: 'ETAG',
    DistributionConfig: {
      Origins: {
        Quantity: 2,
        Items: [
          {
            Id: 'site',
            DomainName: 'site.s3.us-east-1.amazonaws.com',
            OriginAccessControlId: '',
            S3OriginConfig: { OriginAccessIdentity: 'origin-access-identity/cloudfront/EOLD' },
          },
          {
            Id: 'api',
            DomainName: 'api.example.com',
            CustomOriginConfig: { HTTPPort: 80 },
          },
        ],
      },
      DefaultCacheBehavior: behavior(),
      CacheBehaviors: {
        Quantity: 2,
        Items: [
          behavior({
            PathPattern: '/assets/*',
            OriginRequestPolicyId: keptPolicy,
            FunctionAssociations: {
              Quantity: 1,
              Items: [{ FunctionARN: 'arn:viewer-response', EventType: 'viewer-response' }],
            },
          }),
          {
            PathPattern: '/legacy/*',
            TargetOriginId: 'site',
            ViewerProtocolPolicy: 'redirect-to-https',
            MinTTL: 0,
            ForwardedValues: { QueryString: false, Cookies: { Forward: 'none' } },
            FunctionAssociations: { Quantity: 0 },
          },
        ],
      },
    },
  }
}

function behaviors(config: { CacheBehaviors: { Items: Record<string, unknown>[] }; DefaultCacheBehavior: Record<string, unknown> }) {
  return [config.DefaultCacheBehavior, ...config.CacheBehaviors.Items]
}

describe('distribution.sh prepare', () => {
  it('keeps cache policies and an existing origin request policy', () => {
    const dir = tempDir()
    const input = write(dir, 'in.json', distribution())
    const output = join(dir, 'out.json')
    const result = exec(['prepare', input, output, arn, originPolicy, oac])
    expect(result.status).toBe(0)
    expect(result.stderr).toContain('already has origin request policy already-there')
    expect(result.stderr).toContain('/legacy/*')
    expect(result.stderr).toContain('no cache policy')
    const config = JSON.parse(readFileSync(output, 'utf8'))
    const all = behaviors(config)
    const assets = all.find((item) => item.PathPattern === '/assets/*')
    const legacy = all.find((item) => item.PathPattern === '/legacy/*')
    const sdn = all.find((item) => item.PathPattern === '/sdn-list.json')
    expect(config.DefaultCacheBehavior.CachePolicyId).toBe('keep-me')
    expect(config.DefaultCacheBehavior.OriginRequestPolicyId).toBe(originPolicy)
    expect(assets?.CachePolicyId).toBe('keep-me')
    expect(assets?.OriginRequestPolicyId).toBe(keptPolicy)
    expect(legacy?.OriginRequestPolicyId).toBeUndefined()
    expect(sdn?.CachePolicyId).toBe(cachingDisabled)
    expect(sdn?.OriginRequestPolicyId).toBe(originPolicy)
    for (const item of all) {
      const functions = (item.FunctionAssociations as { Items: { EventType: string; FunctionARN: string }[] }).Items
      expect(functions.filter((entry) => entry.EventType === 'viewer-request')).toEqual([
        { FunctionARN: arn, EventType: 'viewer-request' },
      ])
    }
    expect(config.Origins.Items[0].OriginAccessControlId).toBe(oac)
    expect(config.Origins.Items[0].S3OriginConfig.OriginAccessIdentity).toBe('')
    expect(config.Origins.Items[1].OriginAccessControlId).toBeUndefined()
  })

  it('stops on an S3 website endpoint', () => {
    const dir = tempDir()
    const body = distribution()
    body.DistributionConfig.Origins.Items[0].DomainName = 'site.s3-website-us-east-1.amazonaws.com'
    body.DistributionConfig.Origins.Items[0].S3OriginConfig = undefined as unknown as {
      OriginAccessIdentity: string
    }
    const input = write(dir, 'in.json', body)
    const result = exec(['prepare', input, join(dir, 'out.json'), arn, originPolicy, oac])
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('S3 website endpoint')
    expect(result.stderr).toContain('Block Public Access')
  })

  it('stops on an empty file or a config with no cache behaviors', () => {
    const dir = tempDir()
    const empty = join(dir, 'empty.json')
    writeFileSync(empty, '')
    const emptyResult = exec(['prepare', empty, join(dir, 'out.json'), arn, originPolicy, oac])
    expect(emptyResult.status).not.toBe(0)
    expect(emptyResult.stderr).toContain('no distribution config')
    expect(existsSync(join(dir, 'out.json'))).toBe(false)

    const bare = write(dir, 'bare.json', { DistributionConfig: { Origins: { Items: [] } } })
    const bareResult = exec(['prepare', bare, join(dir, 'out2.json'), arn, originPolicy, oac])
    expect(bareResult.status).not.toBe(0)
    expect(bareResult.stderr).toContain('no cache behaviors')
  })

  it('stops when a viewer-request function is already attached', () => {
    const dir = tempDir()
    const body = distribution()
    body.DistributionConfig.DefaultCacheBehavior.FunctionAssociations = {
      Quantity: 1,
      Items: [{ FunctionARN: 'arn:old', EventType: 'viewer-request' }],
    }
    const input = write(dir, 'in.json', body)
    const result = exec(['prepare', input, join(dir, 'out.json'), arn, originPolicy, oac])
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('viewer-request function')
  })
})

describe('distribution.sh check', () => {
  it('accepts the prepared config and rejects a dropped function', () => {
    const dir = tempDir()
    const before = distribution()
    const input = write(dir, 'in.json', before)
    const prepared = join(dir, 'prepared.json')
    expect(exec(['prepare', input, prepared, arn, originPolicy, oac]).status).toBe(0)
    const after = write(dir, 'after.json', {
      ETag: 'NEW',
      DistributionConfig: JSON.parse(readFileSync(prepared, 'utf8')),
    })
    const ok = exec(['check', after, arn, originPolicy, oac, input])
    expect(ok.status).toBe(0)
    expect(ok.stdout).toContain('distribution check ok')

    const broken = JSON.parse(readFileSync(after, 'utf8'))
    broken.DistributionConfig.DefaultCacheBehavior.FunctionAssociations = { Quantity: 0 }
    const brokenPath = write(dir, 'broken.json', broken)
    const failed = exec(['check', brokenPath, arn, originPolicy, oac, input])
    expect(failed.status).not.toBe(0)
    expect(failed.stderr).toContain('viewer-request function')

    const replaced = JSON.parse(readFileSync(after, 'utf8'))
    const assets = replaced.DistributionConfig.CacheBehaviors.Items.find(
      (item: { PathPattern?: string }) => item.PathPattern === '/assets/*',
    )
    assets.OriginRequestPolicyId = 'other'
    const replacedPath = write(dir, 'replaced.json', replaced)
    const replacedResult = exec(['check', replacedPath, arn, originPolicy, oac, input])
    expect(replacedResult.status).not.toBe(0)
    expect(replacedResult.stderr).toContain('origin request policy changed')

    const legacy = JSON.parse(readFileSync(after, 'utf8'))
    const legacyBehavior = legacy.DistributionConfig.CacheBehaviors.Items.find(
      (item: { PathPattern?: string }) => item.PathPattern === '/legacy/*',
    )
    legacyBehavior.OriginRequestPolicyId = originPolicy
    const legacyPath = write(dir, 'legacy.json', legacy)
    const legacyResult = exec(['check', legacyPath, arn, originPolicy, oac, input])
    expect(legacyResult.status).not.toBe(0)
    expect(legacyResult.stderr).toContain('without a cache policy')
  })

  it('fails when the config file is empty', () => {
    const dir = tempDir()
    const after = join(dir, 'after.json')
    writeFileSync(after, '')
    const failed = exec(['check', after, arn, originPolicy, oac])
    expect(failed.status).not.toBe(0)
    expect(failed.stdout).not.toContain('distribution check ok')
    expect(failed.stderr).toContain('no distribution config')

    writeFileSync(after, ' \n')
    const whitespace = exec(['check', after, arn, originPolicy, oac])
    expect(whitespace.status).not.toBe(0)
    expect(whitespace.stdout).not.toContain('distribution check ok')
    expect(whitespace.stderr).toContain('no distribution config')
  })

  it('fails when a failed fetch leaves an empty file', () => {
    const dir = tempDir()
    const input = write(dir, 'in.json', distribution())
    const prepared = join(dir, 'prepared.json')
    expect(exec(['prepare', input, prepared, arn, originPolicy, oac]).status).toBe(0)
    const after = write(dir, 'after.json', {
      ETag: 'NEW',
      DistributionConfig: JSON.parse(readFileSync(prepared, 'utf8')),
    })
    const before = join(dir, 'before.json')
    const fetch = spawnSync('bash', ['-c', ': > "$1"; exit 1', 'fetch', before], { encoding: 'utf8' })
    expect(fetch.status).not.toBe(0)
    const failed = exec(['check', after, arn, originPolicy, oac, before])
    expect(failed.status).not.toBe(0)
    expect(failed.stdout).not.toContain('distribution check ok')
    expect(failed.stderr).toContain('no distribution config')

    const afterFetch = join(dir, 'after-fetch.json')
    const fetched = spawnSync('bash', ['-c', ': > "$1"; exit 1', 'fetch', afterFetch], { encoding: 'utf8' })
    expect(fetched.status).not.toBe(0)
    const afterFailed = exec(['check', afterFetch, arn, originPolicy, oac, input])
    expect(afterFailed.status).not.toBe(0)
    expect(afterFailed.stdout).not.toContain('distribution check ok')
    expect(afterFailed.stderr).toContain('no distribution config')
  })

  it('fails when the config has no cache behaviors', () => {
    const dir = tempDir()
    const after = write(dir, 'after.json', {
      ETag: 'ETAG',
      DistributionConfig: {
        Origins: { Quantity: 0, Items: [] },
        CacheBehaviors: { Quantity: 0, Items: [] },
      },
    })
    const failed = exec(['check', after, arn, originPolicy, oac])
    expect(failed.status).not.toBe(0)
    expect(failed.stdout).not.toContain('distribution check ok')
    expect(failed.stderr).toContain('no cache behaviors')
  })
})

describe('distribution.sh bucket-policy', () => {
  it('adds the CloudFront statement and keeps the origin access identity statement', () => {
    const dir = tempDir()
    const input = write(dir, 'policy.json', {
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'AllowOAI',
          Effect: 'Allow',
          Principal: { AWS: 'arn:aws:iam::cloudfront:user/CloudFront Origin Access Identity EOLD' },
          Action: 's3:GetObject',
          Resource: 'arn:aws:s3:::site/*',
        },
      ],
    })
    const output = join(dir, 'out.json')
    expect(exec(['bucket-policy', input, output, '111122223333', 'E123EXAMPLE', 'site']).status).toBe(0)
    const policy = JSON.parse(readFileSync(output, 'utf8'))
    expect(policy.Statement.map((item: { Sid: string }) => item.Sid)).toEqual([
      'AllowOAI',
      'AllowCloudFrontServicePrincipalReadOnly-E123EXAMPLE',
    ])
    const again = join(dir, 'again.json')
    expect(exec(['bucket-policy', output, again, '111122223333', 'E123EXAMPLE', 'site']).status).toBe(0)
    const second = JSON.parse(readFileSync(again, 'utf8'))
    expect(second.Statement).toHaveLength(2)
  })
})
