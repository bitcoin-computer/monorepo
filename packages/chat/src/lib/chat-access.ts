/** `computer.sync` rejects with this message when the wallet key is not a reader. */
export const DECRYPTION_FAILURE = 'Decryption failure'

export type ChatAccess = {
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

function ownerKeys(owners: ChatAccess['_owners']): string[] {
  if (Array.isArray(owners)) return [...owners]
  if (typeof owners === 'string' && owners) return [owners]
  return []
}

/**
 * True when this key can sync the chat.
 * A `_readers` list limits sync to those keys. Chats with no `_readers` are public.
 */
export function canReadChat(chat: ChatAccess, publicKey: string): boolean {
  if (!Array.isArray(chat._readers)) return true
  return chat._readers.includes(publicKey)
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

/** Participant count from `_readers`, or from `_owners` when the chat has no reader list. */
export function readerCount(chat: ChatAccess): number {
  if (Array.isArray(chat._readers)) return chat._readers.length
  return ownerKeys(chat._owners).length
}
