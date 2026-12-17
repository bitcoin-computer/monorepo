import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { handler } = require(
  join(dirname(fileURLToPath(import.meta.url)), '../cloudfront/geoblock.js'),
) as {
  handler: (event: { request: { headers: Record<string, { value: string }> } }) => {
    statusCode?: number
    body?: string
    headers?: Record<string, { value: string }>
  }
}

function event(country?: string, region?: string) {
  const headers: Record<string, { value: string }> = {}
  if (country) headers['cloudfront-viewer-country'] = { value: country }
  if (region) headers['cloudfront-viewer-country-region'] = { value: region }
  return { request: { method: 'GET', uri: '/', headers } }
}

describe('CloudFront residency function', () => {
  it('blocks California', () => {
    const result = handler(event('US', 'CA'))
    expect(result.statusCode).toBe(403)
    expect(result.body).toContain('not available in your region')
    expect(result.body).not.toMatch(/<script|mnemonic|account/i)
  })

  it('allows Texas', () => {
    const input = event('US', 'TX')
    expect(handler(input)).toBe(input.request)
  })

  it.each([
    ['IR', undefined],
    ['CU', undefined],
    ['KP', undefined],
    ['US', 'NY'],
    ['UA', '43'],
    ['UA', '40'],
    ['UA', '14'],
    ['UA', '09'],
  ])('blocks %s %s', (country, region) => {
    // CloudFront-Viewer-Country-Region is the subdivision code, not "UA-43".
    expect(handler(event(country, region)).statusCode).toBe(403)
  })

  it('blocks a request when the viewer headers are missing', () => {
    expect(handler(event()).statusCode).toBe(403)
  })

  it.each(['US', 'UA'])('blocks %s when CloudFront sends no region header', (country) => {
    expect(handler(event(country)).statusCode).toBe(403)
  })

  it.each(['XX1', '1', 'U S'])('blocks an unrecognised country value %s', (country) => {
    expect(handler(event(country, 'TX')).statusCode).toBe(403)
  })

  it.each(['US', 'UA'])('blocks %s with an unrecognised region value', (country) => {
    expect(handler(event(country, 'C-A')).statusCode).toBe(403)
  })

  it('allows a non-US, non-UA country without a region header', () => {
    const input = event('DE')
    expect(handler(input)).toBe(input.request)
  })
})
