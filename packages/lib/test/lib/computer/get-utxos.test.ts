import { Computer, Contract } from '@bitcoin-computer/lib'
import { chain, expect, network, url } from '../../utils/index.js'

describe('getUTXOs', () => {
  let computer1: Computer
  let computer2: Computer

  before('Fund computers', async () => {
    computer1 = new Computer({ chain, network, url })
    computer2 = new Computer({ chain, network, url })
    await computer1.faucet(1e8)
  })

  it('Should return all UTXOs that do not contain on-chain objects', async () => {
    // computer1 creates two UTXOs for computer2
    const txId1 = await computer1.send(10000n, computer2.getAddress())
    const txId2 = await computer1.send(10000n, computer2.getAddress())

    // Wait until the node has indexed the last transaction
    await computer2.waitForIndexed(txId2)

    // Check that computer2 has both UTXOS
    const utxos = await computer2.getUTXOs({ address: computer2.getAddress(), isObject: false })
    expect(new Set(utxos)).deep.eq(new Set([`${txId1}:0`, `${txId2}:0`]))
  })

  it('Should not return UTXOs that contain on-chain objects', async () => {
    // A smart contract
    class C extends Contract {}

    // Broadcast UTXO containing an on-chain object
    const c = await computer1.new(C, [])
    await computer1.waitForIndexed(c._rev)

    // Check that the UTXO containing the on-chain object is not
    // returned by getUTXOs
    const utxos = await computer1.getUTXOs({ address: computer1.getAddress(), isObject: false })
    expect(!utxos.some((item) => item === c._id))
  })
})
