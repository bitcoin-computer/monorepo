import { BARE_MULTISIG_LIMIT, MAX_WRITERS } from '../contracts/chat'

/** `computer.sync` rejects with this message when the wallet key is not a reader. */
export const DECRYPTION_FAILURE = 'Decryption failure'

export { BARE_MULTISIG_LIMIT, MAX_WRITERS }

const COMPRESSED_PUBLIC_KEY = /^0[23][0-9a-fA-F]{64}$/

export type ChatAccess = {
  writers?: readonly string[] | null
  _readers?: readonly string[] | null
  _owners?: string | readonly string[] | null
}

function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  if (typeof err === 'string') return err
  return ''
}

export function isDecryptionFailure(err: unknown): boolean {
  return errorMessage(err) === DECRYPTION_FAILURE
}

function isScript(owners: string): boolean {
  return owners.includes('OP_CHECKMULTISIG')
}

/** Public keys from an owner array, a single key, or a 1-of-n redeem-script ASM. */
export function ownerKeys(owners: ChatAccess['_owners']): string[] {
  if (Array.isArray(owners)) return [...owners]
  if (typeof owners !== 'string' || !owners) return []
  if (!isScript(owners)) return [owners]
  return owners.split(/\s+/).filter((part) => COMPRESSED_PUBLIC_KEY.test(part))
}

/** Writer keys. `writers` is preferred because `_owners` may be a P2SH script. */
export function writerKeys(chat: ChatAccess): string[] {
  if (Array.isArray(chat.writers)) return [...chat.writers]
  return ownerKeys(chat._owners)
}

/**
 * True when this key can sync the chat.
 * A `_readers` list limits sync to those keys. Chats with no `_readers` are public.
 */
export function canReadChat(chat: ChatAccess, publicKey: string): boolean {
  if (!Array.isArray(chat._readers)) return true
  return chat._readers.includes(publicKey)
}

/** Private when `_readers` is set. Public chats do not store a separate flag. */
export function isPrivateChat(chat: ChatAccess): boolean {
  return Array.isArray(chat._readers)
}

/**
 * A synced chat has the ChatSc name or ChatSc's shape: a channel name and
 * string messages. There is no extra type field.
 */
export function isChatSc(value: unknown): value is ChatAccess & {
  _id?: string
  channelName?: string
  messages?: string[]
} {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const chat = value as {
    constructor?: { name?: string }
    channelName?: unknown
    messages?: unknown
  }
  if (chat.constructor?.name === 'ChatSc') return true
  return (
    typeof chat.channelName === 'string' &&
    Array.isArray(chat.messages) &&
    chat.messages.every((entry) => typeof entry === 'string')
  )
}

/**
 * Chats to show in the list.
 * Private chats (those with `_readers`) appear only for a reader.
 * Older public chats stay listed for an owner, as before.
 */
export function isListedChat(chat: ChatAccess, publicKey: string): boolean {
  if (!canReadChat(chat, publicKey)) return false
  if (Array.isArray(chat._readers)) return true
  return ownerKeys(chat._owners).includes(publicKey)
}

/**
 * Segments whose revision is another segment's `prev` are earlier heads.
 * The list shows the segment nothing else continues.
 */
export function visibleChats<T extends { _rev?: string | null; prev?: string | null }>(
  chats: readonly T[],
): T[] {
  const continued = new Set<string>()
  for (const chat of chats) {
    if (typeof chat.prev === 'string' && chat.prev !== '') continued.add(chat.prev)
  }
  return chats.filter((chat) => typeof chat._rev !== 'string' || !continued.has(chat._rev))
}

/**
 * People in the chat: the union of readers and writers.
 * Writer keys still count when `_owners` is a P2SH script.
 */
export function readerCount(chat: ChatAccess): number {
  const people = new Set<string>([...writerKeys(chat)])
  if (Array.isArray(chat._readers)) {
    for (const key of chat._readers) people.add(key)
  }
  if (people.size > 0) return people.size
  return ownerKeys(chat._owners).length
}
