import type { WalletConfig } from '../wallet-env'
import type { Prevout } from './decode'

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
