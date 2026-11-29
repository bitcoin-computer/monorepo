import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ACK_STORAGE_KEY, hasCurrentAck, readAck, writeAck } from '../src/compliance/ack'
import { ATTESTATION_VERSION, BLOCK_BODY, BLOCK_TITLE } from '../src/compliance/copy'
import {
  decideBlocked,
  readEchoIp,
  resetHostedIndexCache,
} from '../src/compliance/decide'
import { envFlag } from '../src/compliance/flags'
import {
  ipBlocked,
  isBlockedLocation,
  parseDatasetText,
  type BlockIndex,
} from '../src/compliance/geo'
import { createMiddleware, requestIp, type ComplianceResponse } from '../src/compliance/middleware'

const cityCsv = [
  'ip_start,ip_end,continent,country,stateprov,city',
  '1.32.239.0,1.32.239.255,NA,US,California,"Mountain View"',
  '2.18.112.0,2.18.112.255,NA,US,New York,"New York"',
  '1.179.103.0,1.179.103.255,NA,US,Texas,Austin',
  '57.74.110.0,57.74.110.255,NA,CU,Havana,Havana',
  '2.57.3.0,2.57.3.255,AS,IR,Tehran,Tehran',
  '57.73.214.0,57.73.214.255,AS,KP,Pyongyang,Pyongyang',
  '5.105.215.0,5.105.215.255,EU,UA,Donetsk,Donetsk',
  '45.10.32.0,45.10.32.255,EU,UA,Luhansk,Luhansk',
  '37.139.96.0,37.139.96.255,EU,UA,Sebastopol City,Sevastopol',
  '91.200.0.0,91.200.0.255,EU,UA,Kherson,Kherson',
  '1.0.0.0,1.0.0.255,AS,SY,Damascus,Damascus',
  '2001:db8:1::,2001:db8:1::ffff,NA,US,California,Test',
  '2001:db8:2::,2001:db8:2::ffff,NA,CU,Havana,Test',
].join('\n')

function response(): ComplianceResponse & { body: string | Uint8Array } {
  const res = {
    statusCode: 0,
    body: '' as string | Uint8Array,
    setHeader() {},
    end(body?: string | Uint8Array) {
      this.body = body ?? ''
    },
  }
  return res
}

describe('region policy', () => {
  it('blocks California, New York, and the lean OFAC list', () => {
    expect(isBlockedLocation('US', 'California')).toBe(true)
    expect(isBlockedLocation('US', 'New York')).toBe(true)
    expect(isBlockedLocation('CU', 'Havana')).toBe(true)
    expect(isBlockedLocation('IR', 'Tehran')).toBe(true)
    expect(isBlockedLocation('KP', 'Pyongyang')).toBe(true)
    expect(isBlockedLocation('UA', 'Donetsk')).toBe(true)
    expect(isBlockedLocation('UA', 'Luhansk')).toBe(true)
    expect(isBlockedLocation('UA', 'Crimea')).toBe(true)
    expect(isBlockedLocation('UA', 'Sebastopol City')).toBe(true)
  })

  it('allows other US states, Syria, Kherson, and Russia', () => {
    expect(isBlockedLocation('US', 'Texas')).toBe(false)
    expect(isBlockedLocation('SY', 'Damascus')).toBe(false)
    expect(isBlockedLocation('UA', 'Kherson')).toBe(false)
    expect(isBlockedLocation('RU', 'Moscow')).toBe(false)
  })
})

describe('dataset lookup', () => {
  const index = parseDatasetText(cityCsv)

  it('blocks a listed IP and lets an unlisted IP through', () => {
    expect(ipBlocked('1.32.239.10', index)).toBe(true)
    expect(ipBlocked('2.18.112.10', index)).toBe(true)
    expect(ipBlocked('57.74.110.10', index)).toBe(true)
    expect(ipBlocked('2.57.3.10', index)).toBe(true)
    expect(ipBlocked('57.73.214.10', index)).toBe(true)
    expect(ipBlocked('5.105.215.10', index)).toBe(true)
    expect(ipBlocked('45.10.32.10', index)).toBe(true)
    expect(ipBlocked('37.139.96.10', index)).toBe(true)
    expect(ipBlocked('1.179.103.10', index)).toBe(false)
    expect(ipBlocked('91.200.0.10', index)).toBe(false)
    expect(ipBlocked('1.0.0.10', index)).toBe(false)
    expect(ipBlocked('2001:db8:2::1', index)).toBe(true)
    expect(ipBlocked('2001:db8:1::1', index)).toBe(false)
  })

  it('round-trips the compact form', () => {
    const again = parseDatasetText(
      '# note\n4 01020300 010203ff\n4 01020400 0102040a\n6 20010db8000000000000000000000000 20010db80000000000000000000000ff\n',
    )
    expect(ipBlocked('1.2.3.4', again)).toBe(true)
    expect(ipBlocked('1.2.4.5', again)).toBe(true)
    expect(ipBlocked('1.2.4.20', again)).toBe(false)
    expect(ipBlocked('2001:db8::10', again)).toBe(true)
    expect(ipBlocked('8.8.8.8', again)).toBe(false)
  })
})

describe('acknowledgement', () => {
  const saved = new Map<string, string>()
  const storage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => {
      saved.set(key, value)
    },
  }

  beforeEach(() => saved.clear())

  it('stores only the version and timestamp', () => {
    writeAck({ version: ATTESTATION_VERSION, timestamp: '2026-11-29T12:00:00.000Z' }, storage)
    const raw = saved.get(ACK_STORAGE_KEY) ?? ''
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(['timestamp', 'version'])
    expect(hasCurrentAck(readAck(storage))).toBe(true)
  })

  it('treats a different text version as not acknowledged', () => {
    writeAck({ version: '1999-01-01', timestamp: '2026-11-29T12:00:00.000Z' }, storage)
    expect(hasCurrentAck(readAck(storage))).toBe(false)
  })
})

describe('env flags', () => {
  it('uses the hosted default only when the flag is unset', () => {
    expect(envFlag(undefined, true)).toBe(true)
    expect(envFlag(undefined, false)).toBe(false)
    expect(envFlag('false', true)).toBe(false)
    expect(envFlag('true', false)).toBe(true)
  })
})

describe('middleware', () => {
  const index = parseDatasetText(cityCsv)

  function run(ip: string, url: string, geoblock = true) {
    const res = response()
    let nexted = false
    createMiddleware({ geoblock, index })(
      { url, headers: { 'x-forwarded-for': ip }, socket: { remoteAddress: '127.0.0.1' } },
      res,
      () => {
        nexted = true
      },
    )
    return { res, nexted }
  }

  it('shows the block page to a blocked IP and does not continue', () => {
    const { res, nexted } = run('1.32.239.10', '/')
    expect(nexted).toBe(false)
    expect(res.statusCode).toBe(403)
    expect(res.body).toContain(BLOCK_TITLE)
    expect(res.body).toContain(BLOCK_BODY)
    expect(res.body).not.toContain('<script')
    expect(String(res.body)).not.toMatch(/mnemonic|balance|private key/i)
  })

  it('lets an allowed IP through', () => {
    const { res, nexted } = run('1.179.103.10', '/')
    expect(nexted).toBe(true)
    expect(res.body).toBe('')
  })

  it('does not block when the geoblock flag is off', () => {
    const { nexted } = run('1.32.239.10', '/', false)
    expect(nexted).toBe(true)
  })

  it('reports the decision as JSON', () => {
    const blocked = run('57.74.110.9', '/__compliance/access')
    const allowed = run('1.179.103.9', '/__compliance/access')
    expect(blocked.res.body).toBe('{"blocked":true}')
    expect(allowed.res.body).toBe('{"blocked":false}')
    expect(blocked.nexted).toBe(false)
  })

  it('reads the forwarded client IP', () => {
    expect(
      requestIp({
        headers: { 'x-forwarded-for': '2.18.112.8, 10.0.0.1' },
        socket: { remoteAddress: '127.0.0.1' },
      }),
    ).toBe('2.18.112.8')
    expect(
      requestIp({
        headers: { 'cf-connecting-ip': '1.179.103.8', 'x-forwarded-for': '1.32.239.8' },
      }),
    ).toBe('1.179.103.8')
  })
})

describe('static-host decision', () => {
  beforeEach(() => resetHostedIndexCache())

  it('uses the same-origin answer and does not ask for an IP', async () => {
    const urls: string[] = []
    const blocked = await decideBlocked({
      geoblock: true,
      fetchImpl: async (url) => {
        urls.push(String(url))
        return new Response(JSON.stringify({ blocked: true }), { status: 200 })
      },
    })
    expect(blocked).toBe(true)
    expect(urls).toEqual(['/__compliance/access'])
  })

  it('looks up an echoed IP when the host is static', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url === '/__compliance/access') return new Response('<html></html>', { status: 200 })
      if (url === 'https://echo.test/ip') return new Response(JSON.stringify({ ip: '1.32.239.10' }))
      if (url === '/geo-blocked.txt.gz') return new Response(cityCsv)
      return new Response('', { status: 404 })
    })
    const blocked = await decideBlocked({
      geoblock: true,
      fetchImpl: fetchImpl as typeof fetch,
      ipEchoUrl: 'https://echo.test/ip',
    })
    const allowed = await decideBlocked({
      geoblock: true,
      fetchImpl: (async (url: string) => {
        if (url === '/__compliance/access') return new Response('', { status: 404 })
        if (url === 'https://echo.test/ip') return new Response('1.179.103.10')
        if (url === '/geo-blocked.txt.gz') return new Response(cityCsv)
        return new Response('', { status: 404 })
      }) as typeof fetch,
      ipEchoUrl: 'https://echo.test/ip',
    })
    expect(blocked).toBe(true)
    expect(allowed).toBe(false)
  })

  it('does not block when the IP cannot be resolved', async () => {
    const result = await decideBlocked({
      geoblock: true,
      fetchImpl: (async (url: string) => {
        if (url === '/__compliance/access') return new Response('', { status: 404 })
        return new Response('', { status: 503 })
      }) as typeof fetch,
      ipEchoUrl: 'https://echo.test/ip',
    })
    expect(result).toBe(false)
    expect(readEchoIp('not an ip')).toBe('')
  })

  it('skips the check when geoblock is off', async () => {
    const fetchImpl = vi.fn()
    const result = await decideBlocked({ geoblock: false, fetchImpl: fetchImpl as typeof fetch })
    expect(result).toBe(false)
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})

describe('shipped DB-IP block list', () => {
  let index: BlockIndex

  beforeAll(() => {
    const path = join(dirname(fileURLToPath(import.meta.url)), '../data/blocked-ranges.txt.gz')
    index = parseDatasetText(gunzipSync(readFileSync(path)).toString('utf8'))
  })

  it('blocks the sampled regions and lets a Texas address through', () => {
    expect(ipBlocked('1.32.239.0', index)).toBe(true)
    expect(ipBlocked('2.18.112.0', index)).toBe(true)
    expect(ipBlocked('57.74.110.0', index)).toBe(true)
    expect(ipBlocked('2.57.3.0', index)).toBe(true)
    expect(ipBlocked('57.73.214.0', index)).toBe(true)
    expect(ipBlocked('5.105.215.0', index)).toBe(true)
    expect(ipBlocked('45.10.32.0', index)).toBe(true)
    expect(ipBlocked('37.139.96.0', index)).toBe(true)
    expect(ipBlocked('1.179.103.0', index)).toBe(false)
  })

  it('serves that block page for a California address in the shipped list', () => {
    const res = response()
    let nexted = false
    createMiddleware({ geoblock: true, index })(
      { url: '/', headers: { 'x-forwarded-for': '1.32.239.0' } },
      res,
      () => {
        nexted = true
      },
    )
    expect(nexted).toBe(false)
    expect(String(res.body)).toContain('not available in your region')
    expect(String(res.body)).not.toMatch(/mnemonic|account/)
  })
})
