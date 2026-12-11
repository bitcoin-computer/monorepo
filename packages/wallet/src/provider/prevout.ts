import type { WalletConfig } from '../wallet-env'
import type { Prevout } from './decode'

type NodeOutput = { value?: number | string; script?: string; address?: string }
type NodeTx = { txHex?: string; outs?: NodeOutput[] }

export async function loadPrevout(config: WalletConfig, txid: string): Promise<NodeTx> {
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
