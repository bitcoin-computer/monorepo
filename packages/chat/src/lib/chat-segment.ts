import type { Computer, SmartContract } from '@bitcoin-computer/lib'

import { ChatSc, type ChatSegmentState } from '../contracts/chat'

/** Expression for a fresh segment. It does not spend the previous head. */
export function segmentExpression(prev: string, state: ChatSegmentState): string {
  return `new ChatSc(${JSON.stringify(prev)}, ${JSON.stringify(state)})`
}

export async function publishSegment(
  computer: Pick<Computer, 'encode' | 'broadcast'>,
  mod: string,
  prev: string,
  state: ChatSegmentState,
): Promise<SmartContract<typeof ChatSc>> {
  const { tx, effect } = await computer.encode({ exp: segmentExpression(prev, state), mod })
  if (!tx) throw new Error('The segment was not created.')
  await computer.broadcast(tx)
  const created = effect.res
  if (!created || typeof created !== 'object' || Array.isArray(created)) {
    throw new Error('The segment was not created.')
  }
  return created as SmartContract<typeof ChatSc>
}
