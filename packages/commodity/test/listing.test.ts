import { execFileSync } from 'node:child_process'
import { expect } from 'chai'
import { CommodityHelper } from '../src/helper.js'
import {
  BUY_ORDER_CLASS_HASH,
  BUY_ORDER_TX_WRAPPER_CLASS_HASH,
  COMMODITY_CLASS_HASH,
  ORDER_BOOK_CLASS_HASHES,
  SALE_CLASS_HASH,
  SELL_TX_WRAPPER_CLASS_HASH,
  classHashIs,
  classHashQualifies,
  moduleQualifies,
  moduleSourceHash,
  openWindowSourceHash,
  orderBookSourceQualifies,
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

  it('publishes each order-book class hash beside the Commodity hash', () => {
    const hashes = Object.values(ORDER_BOOK_CLASS_HASHES)
    expect(hashes).to.deep.eq([
      SALE_CLASS_HASH,
      BUY_ORDER_CLASS_HASH,
      SELL_TX_WRAPPER_CLASS_HASH,
      BUY_ORDER_TX_WRAPPER_CLASS_HASH,
    ])
    expect(new Set(hashes).size).to.eq(hashes.length)
    for (const hash of hashes) {
      expect(hash).to.match(/^[0-9a-f]{64}$/)
      expect(hash).to.not.eq(COMMODITY_CLASS_HASH)
      expect(classHashQualifies(hash)).to.eq(false)
      expect(classHashIs(hash, hash)).to.eq(true)
    }
    expect(classHashIs(COMMODITY_CLASS_HASH, SALE_CLASS_HASH)).to.eq(false)
    expect(orderBookSourceQualifies('sale', `export class Sale {}\n`)).to.eq(false)
  })

  it('recomputes the Sale class hash from the release build', () => {
    const hash = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        "import { Sale } from '../swap/build/src/sale.js'; import { Sha256 } from './build/src/sha256.js'; process.stdout.write(Sha256.hash('export ' + Sale.toString()))",
      ],
      { cwd: process.cwd(), encoding: 'utf8' },
    )
    expect(hash).to.eq(SALE_CLASS_HASH)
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
