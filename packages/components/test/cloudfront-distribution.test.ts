import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const script = join(dirname(fileURLToPath(import.meta.url)), '../cloudfront/distribution.sh')
const arn = 'arn:aws:cloudfront::111122223333:function/bc-residency-geoblock'
const originPolicy = 'origin-policy'
const oac = 'oac-id'
const originId = 'site'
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

function prepareCmd(input: string, output: string) {
  return ['prepare', input, output, arn, originPolicy, oac, originId]
}

function checkCmd(after: string, before?: string) {
  const args = ['check', after, arn, originPolicy, oac, originId]
  if (before !== undefined) args.push(before)
  return args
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
        Quantity: 3,
        Items: [
          {
            Id: 'site',
            DomainName: 'site.s3.us-east-1.amazonaws.com',
            OriginAccessControlId: '',
            S3OriginConfig: { OriginAccessIdentity: 'origin-access-identity/cloudfront/EOLD' },
          },
          {
            Id: 'logs',
            DomainName: 'logs.s3.us-east-1.amazonaws.com',
            OriginAccessControlId: 'leave-me',
            S3OriginConfig: { OriginAccessIdentity: 'origin-access-identity/cloudfront/ELOGS' },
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
        Quantity: 1,
        Items: [
          behavior({
            PathPattern: '/assets/*',
            FunctionAssociations: {
              Quantity: 1,
              Items: [{ FunctionARN: 'arn:viewer-response', EventType: 'viewer-response' }],
            },
          }),
        ],
      },
    },
  }
}

function behaviors(config: { CacheBehaviors: { Items: Record<string, unknown>[] }; DefaultCacheBehavior: Record<string, unknown> }) {
  return [config.DefaultCacheBehavior, ...config.CacheBehaviors.Items]
}

describe('distribution.sh prepare', () => {
  it('sets the origin request policy and Origin Access Control on the site origin', () => {
    const dir = tempDir()
    const input = write(dir, 'in.json', distribution())
    const output = join(dir, 'out.json')
    const result = exec(prepareCmd(input, output))
    expect(result.status).toBe(0)
    const config = JSON.parse(readFileSync(output, 'utf8'))
    const all = behaviors(config)
    const assets = all.find((item) => item.PathPattern === '/assets/*')
    const sdn = all.find((item) => item.PathPattern === '/sdn-list.json')
    expect(config.DefaultCacheBehavior.CachePolicyId).toBe('keep-me')
    expect(config.DefaultCacheBehavior.OriginRequestPolicyId).toBe(originPolicy)
    expect(assets?.CachePolicyId).toBe('keep-me')
    expect(assets?.OriginRequestPolicyId).toBe(originPolicy)
    expect(sdn?.CachePolicyId).toBe(cachingDisabled)
    expect(sdn?.OriginRequestPolicyId).toBe(originPolicy)
    for (const item of all) {
      const functions = (item.FunctionAssociations as { Items: { EventType: string; FunctionARN: string }[] }).Items
      expect(functions.filter((entry) => entry.EventType === 'viewer-request')).toEqual([
        { FunctionARN: arn, EventType: 'viewer-request' },
      ])
    }
    const site = config.Origins.Items.find((item: { Id: string }) => item.Id === 'site')
    const logs = config.Origins.Items.find((item: { Id: string }) => item.Id === 'logs')
    const api = config.Origins.Items.find((item: { Id: string }) => item.Id === 'api')
    expect(site.OriginAccessControlId).toBe(oac)
    expect(site.S3OriginConfig.OriginAccessIdentity).toBe('')
    expect(logs.OriginAccessControlId).toBe('leave-me')
    expect(logs.S3OriginConfig.OriginAccessIdentity).toBe('origin-access-identity/cloudfront/ELOGS')
    expect(api.OriginAccessControlId).toBeUndefined()
  })

  it('stops on an S3 website endpoint', () => {
    const dir = tempDir()
    const body = distribution()
    body.DistributionConfig.Origins.Items[0].DomainName = 'site.s3-website-us-east-1.amazonaws.com'
    body.DistributionConfig.Origins.Items[0].S3OriginConfig = undefined as unknown as {
      OriginAccessIdentity: string
    }
    const input = write(dir, 'in.json', body)
    const result = exec(prepareCmd(input, join(dir, 'out.json')))
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('S3 website endpoint')
    expect(result.stderr).toContain('Block Public Access')
  })

  it('leaves a website endpoint that is not the site origin', () => {
    const dir = tempDir()
    const body = distribution()
    body.DistributionConfig.Origins.Items[1].DomainName = 'logs.s3-website-us-east-1.amazonaws.com'
    const input = write(dir, 'in.json', body)
    const output = join(dir, 'out.json')
    const result = exec(prepareCmd(input, output))
    expect(result.status).toBe(0)
    const config = JSON.parse(readFileSync(output, 'utf8'))
    const logs = config.Origins.Items.find((item: { Id: string }) => item.Id === 'logs')
    expect(logs.OriginAccessControlId).toBe('leave-me')
    expect(config.Origins.Items.find((item: { Id: string }) => item.Id === 'site').OriginAccessControlId).toBe(oac)
  })

  it('stops on an empty file or a config with no cache behaviors', () => {
    const dir = tempDir()
    const empty = join(dir, 'empty.json')
    const output = join(dir, 'out.json')
    writeFileSync(output, 'stale')
    writeFileSync(empty, '')
    const emptyResult = exec(prepareCmd(empty, output))
    expect(emptyResult.status).not.toBe(0)
    expect(emptyResult.stderr).toContain('no distribution config')
    expect(existsSync(output)).toBe(false)

    const bare = write(dir, 'bare.json', { DistributionConfig: { Origins: { Items: [] } } })
    const bareResult = exec(prepareCmd(bare, join(dir, 'out2.json')))
    expect(bareResult.status).not.toBe(0)
    expect(bareResult.stderr).toContain('no cache behaviors')
  })

  it('stops when a viewer-request function or Lambda@Edge association is already attached', () => {
    const dir = tempDir()
    const body = distribution()
    body.DistributionConfig.DefaultCacheBehavior.FunctionAssociations = {
      Quantity: 1,
      Items: [{ FunctionARN: 'arn:old', EventType: 'viewer-request' }],
    }
    const input = write(dir, 'in.json', body)
    const result = exec(prepareCmd(input, join(dir, 'out.json')))
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('viewer-request function')

    const lambda = distribution()
    ;(lambda.DistributionConfig.DefaultCacheBehavior as { LambdaFunctionAssociations?: unknown }).LambdaFunctionAssociations = {
      Quantity: 1,
      Items: [{ LambdaFunctionARN: 'arn:aws:lambda:us-east-1:1:function:edge', EventType: 'viewer-request' }],
    }
    const lambdaInput = write(dir, 'lambda.json', lambda)
    const lambdaResult = exec(prepareCmd(lambdaInput, join(dir, 'lambda-out.json')))
    expect(lambdaResult.status).not.toBe(0)
    expect(lambdaResult.stderr).toContain('Lambda@Edge')
  })

  it('keeps a viewer-request function that is already the geoblock ARN', () => {
    const dir = tempDir()
    const input = write(dir, 'in.json', distribution())
    const output = join(dir, 'out.json')
    expect(exec(prepareCmd(input, output)).status).toBe(0)
    const again = write(dir, 'again.json', {
      ETag: 'NEW',
      DistributionConfig: JSON.parse(readFileSync(output, 'utf8')),
    })
    const second = join(dir, 'second.json')
    const result = exec(prepareCmd(again, second))
    expect(result.status).toBe(0)
    const config = JSON.parse(readFileSync(second, 'utf8'))
    for (const item of behaviors(config)) {
      const functions = (item.FunctionAssociations as { Items: { EventType: string; FunctionARN: string }[] }).Items
      expect(functions.filter((entry) => entry.EventType === 'viewer-request')).toEqual([
        { FunctionARN: arn, EventType: 'viewer-request' },
      ])
    }
  })

  it('stops when a behavior has a different origin request policy', () => {
    const dir = tempDir()
    const body = distribution()
    body.DistributionConfig.DefaultCacheBehavior.OriginRequestPolicyId = 'already-there'
    const input = write(dir, 'in.json', body)
    const output = join(dir, 'out.json')
    writeFileSync(output, 'stale')
    const result = exec(prepareCmd(input, output))
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('origin request policy')
    expect(result.stderr).toContain(originPolicy)
    expect(existsSync(output)).toBe(false)
  })

  it('refuses an empty argument and removes a previous output', () => {
    const dir = tempDir()
    const input = write(dir, 'in.json', distribution())
    const output = join(dir, 'out.json')
    writeFileSync(output, '{"stale":true}')
    const result = exec(['prepare', input, output, arn, '', oac, originId])
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('Usage')
    expect(existsSync(output)).toBe(false)
  })
})

describe('distribution.sh check', () => {
  it('accepts the prepared config and rejects a dropped function', () => {
    const dir = tempDir()
    const input = write(dir, 'in.json', distribution())
    const prepared = join(dir, 'prepared.json')
    expect(exec(prepareCmd(input, prepared)).status).toBe(0)
    const after = write(dir, 'after.json', {
      ETag: 'NEW',
      DistributionConfig: JSON.parse(readFileSync(prepared, 'utf8')),
    })
    const ok = exec(checkCmd(after, input))
    expect(ok.status).toBe(0)
    expect(ok.stdout).toContain('distribution check ok')

    const logsChanged = JSON.parse(readFileSync(after, 'utf8'))
    logsChanged.DistributionConfig.Origins.Items.find((item: { Id: string }) => item.Id === 'logs').OriginAccessControlId = ''
    const logsPath = write(dir, 'logs.json', logsChanged)
    const logsOk = exec(checkCmd(logsPath, input))
    expect(logsOk.status).toBe(0)

    const broken = JSON.parse(readFileSync(after, 'utf8'))
    broken.DistributionConfig.DefaultCacheBehavior.FunctionAssociations = { Quantity: 0 }
    const brokenPath = write(dir, 'broken.json', broken)
    const failed = exec(checkCmd(brokenPath, input))
    expect(failed.status).not.toBe(0)
    expect(failed.stderr).toContain('viewer-request function')

    const site = JSON.parse(readFileSync(after, 'utf8'))
    site.DistributionConfig.Origins.Items.find((item: { Id: string }) => item.Id === 'site').OriginAccessControlId = ''
    const sitePath = write(dir, 'site.json', site)
    const siteResult = exec(checkCmd(sitePath, input))
    expect(siteResult.status).not.toBe(0)
    expect(siteResult.stderr).toContain('Origin Access Control')
  })

  it('fails when a behavior has no origin request policy or a different one', () => {
    const dir = tempDir()
    const input = write(dir, 'in.json', distribution())
    const prepared = join(dir, 'prepared.json')
    expect(exec(prepareCmd(input, prepared)).status).toBe(0)
    const after = JSON.parse(readFileSync(prepared, 'utf8'))
    delete after.DefaultCacheBehavior.OriginRequestPolicyId
    const missing = write(dir, 'missing.json', { ETag: 'NEW', DistributionConfig: after })
    const missingResult = exec(checkCmd(missing))
    expect(missingResult.status).not.toBe(0)
    expect(missingResult.stdout).not.toContain('distribution check ok')
    expect(missingResult.stderr).toContain('no origin request policy')

    const other = JSON.parse(readFileSync(prepared, 'utf8'))
    other.DefaultCacheBehavior.OriginRequestPolicyId = 'other'
    const otherPath = write(dir, 'other.json', { ETag: 'NEW', DistributionConfig: other })
    const otherResult = exec(checkCmd(otherPath))
    expect(otherResult.status).not.toBe(0)
    expect(otherResult.stderr).toContain('other')
    expect(otherResult.stderr).toContain(originPolicy)

    const legacy = JSON.parse(readFileSync(prepared, 'utf8'))
    legacy.CacheBehaviors.Items.push({
      PathPattern: '/legacy/*',
      TargetOriginId: 'site',
      ViewerProtocolPolicy: 'redirect-to-https',
      OriginRequestPolicyId: originPolicy,
      FunctionAssociations: { Quantity: 1, Items: [{ FunctionARN: arn, EventType: 'viewer-request' }] },
    })
    const legacyPath = write(dir, 'legacy.json', { ETag: 'NEW', DistributionConfig: legacy })
    const legacyResult = exec(checkCmd(legacyPath))
    expect(legacyResult.status).not.toBe(0)
    expect(legacyResult.stderr).toContain('without a cache policy')
  })

  it('fails when the config file is empty', () => {
    const dir = tempDir()
    const after = join(dir, 'after.json')
    writeFileSync(after, '')
    const failed = exec(checkCmd(after))
    expect(failed.status).not.toBe(0)
    expect(failed.stdout).not.toContain('distribution check ok')
    expect(failed.stderr).toContain('no distribution config')

    writeFileSync(after, ' \n')
    const whitespace = exec(checkCmd(after))
    expect(whitespace.status).not.toBe(0)
    expect(whitespace.stdout).not.toContain('distribution check ok')
    expect(whitespace.stderr).toContain('no distribution config')
  })

  it('fails when a failed fetch leaves an empty file', () => {
    const dir = tempDir()
    const input = write(dir, 'in.json', distribution())
    const prepared = join(dir, 'prepared.json')
    expect(exec(prepareCmd(input, prepared)).status).toBe(0)
    const after = write(dir, 'after.json', {
      ETag: 'NEW',
      DistributionConfig: JSON.parse(readFileSync(prepared, 'utf8')),
    })
    const before = join(dir, 'before.json')
    const fetch = spawnSync('bash', ['-c', ': > "$1"; exit 1', 'fetch', before], { encoding: 'utf8' })
    expect(fetch.status).not.toBe(0)
    const failed = exec(checkCmd(after, before))
    expect(failed.status).not.toBe(0)
    expect(failed.stdout).not.toContain('distribution check ok')
    expect(failed.stderr).toContain('no distribution config')

    const afterFetch = join(dir, 'after-fetch.json')
    const fetched = spawnSync('bash', ['-c', ': > "$1"; exit 1', 'fetch', afterFetch], { encoding: 'utf8' })
    expect(fetched.status).not.toBe(0)
    const afterFailed = exec(checkCmd(afterFetch, input))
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
    const failed = exec(checkCmd(after))
    expect(failed.status).not.toBe(0)
    expect(failed.stdout).not.toContain('distribution check ok')
    expect(failed.stderr).toContain('no cache behaviors')
  })

  it('refuses an empty argument', () => {
    const dir = tempDir()
    const after = write(dir, 'after.json', distribution())
    const failed = exec(['check', after, arn, originPolicy, oac, ''])
    expect(failed.status).not.toBe(0)
    expect(failed.stderr).toContain('Usage')
    expect(failed.stdout).not.toContain('distribution check ok')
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

    const stale = join(dir, 'empty.json')
    writeFileSync(stale, '{"stale":true}')
    const emptyAccount = exec(['bucket-policy', input, stale, '', 'E123EXAMPLE', 'site'])
    expect(emptyAccount.status).not.toBe(0)
    expect(emptyAccount.stderr).toContain('Usage')
    expect(existsSync(stale)).toBe(false)
  })
})
