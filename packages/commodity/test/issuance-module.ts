/**
 * One in-window Commodity deployment for the regtest suite.
 *
 * Start is deployment height plus 18000. Mining that gap on every test would
 * stall the shared node, so the first caller mines once and later calls reuse
 * the module while the chain is still inside its subsidy window.
 */
import { createHash } from 'crypto'
import { readFileSync, writeFileSync } from 'fs'
import { Computer } from '@bitcoin-computer/lib'
import { Commodity, config } from '../src/commodity.js'
import { CommodityHelper } from '../src/helper.js'

const MINE_SINK_ADDRESS = 'mrpdUjdfFZQWRYaqgqjgoXTJqn5rwahTHr'
const CACHE = '/tmp/w1-1-commodity-mod.json'

function rpcMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  if (err && typeof err === 'object' && 'message' in err) return String(err.message)
  return String(err)
}

/** Mine `n` blocks. A parallel generator can reject a batch; retry a smaller one. */
export async function mineBlocks(computer: Computer, n: number): Promise<number> {
  let height = 0
  let left = n
  while (left > 0) {
    let size = Math.min(left, 250)
    let attempts = 0
    for (;;) {
      try {
        const hashes: string[] = await computer.rpc(
          'generateToAddress',
          `${size} ${MINE_SINK_ADDRESS}`,
        )
        const last = hashes[hashes.length - 1]
        const blockInfo = await computer.rpc('getBlock', `${last} 1`)
        height = blockInfo.height as number
        left -= size
        console.log(`mined ${size} blocks, height ${height}, ${left} left`)
        break
      } catch (err) {
        attempts += 1
        if (!/block not accepted|ProcessNewBlock/.test(rpcMessage(err)) || attempts > 12) throw err
        size = Math.max(1, Math.floor(size / 2))
        await new Promise((resolve) => setTimeout(resolve, 300 * attempts))
      }
    }
  }
  return height
}

async function indexedTip(url: string, chain: string, network: string): Promise<number> {
  const res = await fetch(`${url}/v1/${chain}/${network}/indexed-tip`)
  if (!res.ok) throw new Error(`indexed-tip ${res.status}`)
  const body = (await res.json()) as { tip: number }
  return body.tip
}

export async function waitIndexedTo(
  url: string,
  chain: string,
  network: string,
  height: number,
): Promise<void> {
  const deadline = Date.now() + 40 * 60 * 1000
  while (Date.now() < deadline) {
    if ((await indexedTip(url, chain, network)) >= height) return
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  throw new Error(`Indexed tip did not reach ${height}`)
}

export async function issuanceModule(
  computer: Computer,
): Promise<{ mod: string; start: number }> {
  const url = process.env.BCN_URL ?? config.DEFAULT_URL
  const chain = process.env.BCN_CHAIN ?? config.DEFAULT_CHAIN
  const network = process.env.BCN_NETWORK ?? config.DEFAULT_NETWORK
  const source = CommodityHelper.moduleSource()
  const sourceHash = createHash('sha256').update(source).digest('hex')

  try {
    const cached = JSON.parse(readFileSync(CACHE, 'utf8')) as {
      source?: string
      mod?: string
      start?: number
    }
    if (cached.source === sourceHash && cached.mod && Number.isInteger(cached.start)) {
      const info = await computer.rpc('getBlockchainInfo', '')
      const tip = Number(info.blocks)
      if (tip >= cached.start! && tip < cached.start! + Commodity.ISSUANCE_BLOCKS) {
        await waitIndexedTo(url, chain, network, tip)
        return { mod: cached.mod, start: cached.start! }
      }
    }
  } catch {
    // No usable cache. Deploy below.
  }

  try {
    const { balance } = await computer.getBalance()
    if (balance < 3e8) await computer.faucet(5e8)
  } catch {
    await computer.faucet(5e8)
  }
  const mod = await new CommodityHelper(computer).deploy()
  await mineBlocks(computer, 1)
  const deployHeight = await computer.txIdToBlockHeight(mod.split(':')[0].toLowerCase())
  const start = deployHeight + Commodity.START_DELAY
  const info = await computer.rpc('getBlockchainInfo', '')
  const need = start - Number(info.blocks)
  if (need > 0) await mineBlocks(computer, need)
  const after = await computer.rpc('getBlockchainInfo', '')
  await waitIndexedTo(url, chain, network, Number(after.blocks))
  writeFileSync(CACHE, JSON.stringify({ source: sourceHash, mod, start }))
  return { mod, start }
}
