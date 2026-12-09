import { assertNotListed, isListed, loadList } from '@bitcoin-computer/sdn-screen/browser'

describe('sdn-screen browser entry', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('screens an address through the real browser build', async () => {
    const list = {
      sourceUrl: 'https://www.treasury.gov/ofac/downloads/sanctions/1.0/sdn_advanced.xml',
      publishDate: '2026-01-02',
      sha256: 'abc',
      refreshedAt: new Date().toISOString(),
      maxAgeMs: 48 * 60 * 60 * 1000,
      ok: true,
      chains: { LTC: ['LtcListedFixtureAddress'] },
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => list })),
    )
    await loadList('/sdn-list.json')
    expect(isListed('LtcListedFixtureAddress', 'LTC')).toBe(true)
    expect(isListed('LtcRandomUnusedAddress', 'LTC')).toBe(false)
    expect(() => assertNotListed('LtcListedFixtureAddress', 'LTC')).toThrow(/listed/)
  })
})
