import { Computer } from '@bitcoin-computer/lib'
import { chain, expect, network, url, waitForBlockIndexed } from '../../utils/index.js'

describe('getBalance', () => {
  it('Should return the balance', async () => {
    // Create and fund wallet
    const computer = new Computer({ chain, network, url })
    const { txId } = await computer.faucet(1e6)

    // The faucet mines a block, so wait until the node has indexed it
    await waitForBlockIndexed(computer, await computer.txIdToBlockHeight(txId))

    // Check wallet
    expect(await computer.getBalance()).to.deep.eq({
      confirmed: BigInt(1e6),
      unconfirmed: 0n,
      balance: BigInt(1e6),
    })
  })
})
