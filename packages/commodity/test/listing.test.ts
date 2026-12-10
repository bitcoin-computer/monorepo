import { expect } from 'chai'
import { CommodityHelper } from '../src/helper.js'
import {
  COMMODITY_CLASS_HASH,
  classHashQualifies,
  moduleQualifies,
  moduleSourceHash,
  openWindowSourceHash,
  sortListings,
} from '../src/listing.js'

describe('Commodity class hash', () => {
  it('recomputes the published hash from moduleSource()', () => {
    expect(moduleSourceHash(CommodityHelper.moduleSource())).to.eq(COMMODITY_CLASS_HASH)
  })

  it('qualifies the published source and rejects a different module', () => {
    const source = CommodityHelper.moduleSource()
    expect(moduleQualifies(source)).to.eq(true)
    expect(classHashQualifies(COMMODITY_CLASS_HASH)).to.eq(true)
    expect(moduleQualifies(`${source}\nexport class Other {}`)).to.eq(false)
    expect(classHashQualifies('f'.repeat(64))).to.eq(false)
    expect(classHashQualifies('')).to.eq(false)
  })

  it('treats the open-window copy as an extra hash, not a published one', () => {
    const open = CommodityHelper.moduleSource()
      .split('deployHeight + 18000')
      .join('deployHeight + 0')
    const extra = openWindowSourceHash()
    expect(extra).to.not.eq(COMMODITY_CLASS_HASH)
    expect(moduleQualifies(open)).to.eq(false)
    expect(moduleQualifies(open, [extra])).to.eq(true)
  })
})

describe('listing sort', () => {
  const rows = [
    { tokenMod: 'bbbb:0', name: 'Alpha', deployedAt: 9 },
    { tokenMod: 'aaaa:10', name: 'Zed', deployedAt: 3 },
    { tokenMod: 'aaaa:2', name: 'Alpha', deployedAt: 3 },
  ]

  it('defaults to module id, txid then numeric vout', () => {
    expect(sortListings(rows).map((row) => row.tokenMod)).to.deep.eq([
      'aaaa:2',
      'aaaa:10',
      'bbbb:0',
    ])
  })

  it('can sort by name or deploy block, still breaking ties by module id', () => {
    expect(sortListings(rows, 'name').map((row) => row.tokenMod)).to.deep.eq([
      'aaaa:2',
      'bbbb:0',
      'aaaa:10',
    ])
    expect(sortListings(rows, 'date').map((row) => row.tokenMod)).to.deep.eq([
      'aaaa:2',
      'aaaa:10',
      'bbbb:0',
    ])
  })
})
