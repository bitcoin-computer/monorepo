/**
 * This module is software people may run. It is not an offering of securities
 * by BCDB Inc. There is no promise of profit, dividend, or repurchase. BCDB
 * Inc. does not custody user keys or user inventory in this module.
 * MIT License.
 */
import { Contract, Computer, SmartContract } from '@bitcoin-computer/lib'

export class NFT extends Contract {
  name: string
  artist: string
  url: string
  offerTxRev: string

  constructor(name = '', artist = '', url = '') {
    super({ name, artist, url })
  }
  transfer(to) {
    this._owners = [to]
    this.offerTxRev = undefined
  }
  list(rev) {
    this.offerTxRev = rev
  }
  unlist() {
    this.offerTxRev = undefined
  }
}

export interface ITBC721 {
  deploy(): Promise<string>
  mint(name: string, artist: string, url: string): Promise<SmartContract<typeof NFT>>
  balanceOf(publicKey: string): Promise<number>
  ownersOf(tokenId: string): Promise<string[]>
  transfer(to: string, tokenId: string): Promise<void>
}

export class NftHelper implements ITBC721 {
  computer: Computer
  mod: string | undefined

  constructor(computer: Computer, mod?: string) {
    this.computer = computer
    this.mod = mod
  }

  async deploy() {
    this.mod = await this.computer.deploy(`export ${NFT}`)
    return this.mod
  }

  async mint(name: string, artist: string, url: string): Promise<SmartContract<typeof NFT>> {
    const { tx, effect } = (await this.computer.encode({
      exp: `new NFT("${name}", "${artist}", "${url}")`,
      mod: this.mod,
    })) as { tx; effect }
    await this.computer.broadcast(tx)
    return effect.res
  }

  async balanceOf(publicKey: string): Promise<number> {
    const { mod } = this
    const revs = await this.computer.getOUTXOs({ publicKey, mod })
    const objects: SmartContract<typeof NFT>[] = (await Promise.all(
      revs.map((rev: string) => this.computer.sync<typeof NFT>(rev)),
    )) as SmartContract<typeof NFT>[]
    return objects.length
  }

  async ownersOf(tokenId: string): Promise<string[]> {
    const rev = await this.computer.latest(tokenId)
    const obj = (await this.computer.sync<typeof NFT>(rev)) as SmartContract<typeof NFT>
    return obj._owners as string[]
  }

  async transfer(to: string, tokenId: string): Promise<void> {
    const rev = await this.computer.latest(tokenId)
    const obj = (await this.computer.sync<typeof NFT>(rev)) as SmartContract<typeof NFT>
    await obj.transfer(to)
  }
}
