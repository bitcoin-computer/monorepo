import { Buffer } from 'buffer'
import type { WalletConfig } from '../wallet-env'
import type { Prevout } from './decode'

function isPlaceholderHash(hash: Uint8Array): boolean {
  return hash.length === 32 && hash.every((byte) => byte === 0)
}

function txidOf(hash: Buffer): string {
  return Buffer.from(hash).reverse().toString('hex')
}

type NodeOutput = { value?: number | string; script?: string; address?: string }
type NodeTx = { txHex?: string; outs?: NodeOutput[] }

export function isMockTxid(txid: string): boolean {
  return /^0{64}$/.test(txid)
}

export async function loadPrevout(config: WalletConfig, txid: string): Promise<NodeTx> {
  if (isMockTxid(txid)) {
    throw new Error('This input is a mock payment. It has no previous transaction.')
  }
  const root = config.nodeUrl.replace(/\/$/, '')
  const response = await fetch(`${root}/v1/${config.chain}/${config.network}/tx/${txid}/json`)
  if (!response.ok) throw new Error(`Could not read previous transaction ${txid}.`)
  return (await response.json()) as NodeTx
}

/** Loads a previous transaction for every real input. Placeholder inputs are left empty. */
export async function prevoutsForInputs(
  inputs: { hash: Uint8Array; index: number }[],
  load: (txid: string) => Promise<NodeTx>,
): Promise<(Prevout | null)[]> {
  const prevouts: (Prevout | null)[] = []
  for (const input of inputs) {
    if (isPlaceholderHash(input.hash)) {
      prevouts.push(null)
      continue
    }
    const tx = await load(txidOf(Buffer.from(input.hash)))
    prevouts.push(prevoutAt(tx, input.index))
  }
  return prevouts
}

export function prevoutAt(tx: NodeTx, vout: number): Prevout {
  const out = tx.outs?.[vout]
  if (!tx.txHex || !out || out.script === undefined || out.value === undefined) {
    throw new Error('The node did not return the previous output.')
  }
  return {
    txHex: tx.txHex,
    value: Number(out.value),
    script: out.script,
    address: out.address,
  }
}
