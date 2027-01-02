import type { Computer, SmartContract } from '@bitcoin-computer/lib'

import { ChatSc, type ChatSegmentState } from '../contracts/chat'

type ChatComputer = Pick<Computer, 'new'>

function createdChat(value: unknown, missing: string): SmartContract<typeof ChatSc> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !('_id' in value) || !value._id) {
    throw new Error(missing)
  }
  return value as SmartContract<typeof ChatSc>
}

/**
 * The first segment. `computer.new` signs through the wallet drawer and then broadcasts.
 * `isPrivate` sets `_readers` to the creator. `false` leaves it unset.
 */
export async function publishChat(
  computer: ChatComputer,
  mod: string,
  name: string,
  publicKey: string,
  isPrivate: boolean,
): Promise<SmartContract<typeof ChatSc>> {
  // The class has two constructors. This call is the (name, key, private) one.
  const args = [name, publicKey, isPrivate] as unknown as ConstructorParameters<typeof ChatSc>
  return createdChat(await computer.new(ChatSc, args, mod), 'The chat was not created.')
}

/**
 * A fresh segment. `computer.new` signs through the wallet drawer and then broadcasts.
 * The previous head is not an input, so a new reader only syncs this object.
 */
export async function publishSegment(
  computer: Pick<Computer, 'new'>,
  mod: string,
  prev: string,
  state: ChatSegmentState,
): Promise<SmartContract<typeof ChatSc>> {
  return createdChat(await computer.new(ChatSc, [prev, state], mod), 'The segment was not created.')
}
