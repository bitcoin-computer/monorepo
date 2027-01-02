import { Contract } from '@bitcoin-computer/lib'

/** Bare multisig is standard for at most this many keys. */
export const BARE_MULTISIG_LIMIT = 3

/** A 1-of-n P2SH redeem script of compressed keys fits this many writers. */
export const MAX_WRITERS = 15

/**
 * Chat stored on Bitcoin Computer.
 *
 * `messages` are JSON strings `{ text, publicKey, time }`.
 * `writers` is the list of public keys that can broadcast updates.
 * `_readers` can sync the chat. Anyone else gets "Decryption failure".
 * A key can be a reader without being a writer, and the other way around.
 *
 * `_owners` is derived from `writers`. Up to 3 keys it is that array, which
 * Bitcoin Computer spends as a 1-of-n bare multisig. Bare multisig is standard
 * only up to 3 keys. From 4 through 15 keys, `_owners` is the ASM of a 1-of-n
 * P2SH redeem script (`OP_1 <keys> OP_n OP_CHECKMULTISIG`). A compressed-key
 * redeem script fits 15 keys. This is not a threshold signature.
 * Sync the object, then call these methods.
 */
export class ChatSc extends Contract {
  messages!: string[]
  channelName!: string
  writers!: string[]
  _owners!: string | string[]
  _readers!: string[]

  constructor(channelName: string, publicKey: string) {
    super({
      messages: [],
      channelName,
      writers: [publicKey],
      _readers: [publicKey],
      _owners: [publicKey],
    })
  }

  /** Append one JSON message string. */
  post(message: string) {
    this.messages.push(message)
  }

  /** Add a public key as a writer and a reader, so they can post and sync. */
  invite(publicKey: string) {
    this.addWriter(publicKey)
    this.addReader(publicKey)
  }

  /** Let a public key sync the chat without granting a write. */
  addReader(publicKey: string) {
    if (!publicKey) throw new Error('A public key is required.')
    this.ensureWriters()
    if (!Array.isArray(this._readers)) {
      this._readers = Array.isArray(this._owners) ? this._owners.slice() : this.writers.slice()
    }
    if (!this._readers.includes(publicKey)) this._readers.push(publicKey)
  }

  /**
   * Grant a write without granting read access.
   * At most 15 writers. The 4th writer switches `_owners` to a P2SH script.
   */
  addWriter(publicKey: string) {
    if (!publicKey) throw new Error('A public key is required.')
    this.ensureWriters()
    if (this.writers.includes(publicKey)) return
    // Deploy stores this class, not the constants above it.
    if (this.writers.length >= 15) throw new Error('A chat can have at most 15 writers.')
    this.writers.push(publicKey)
    this.syncOwners()
  }

  /**
   * Drop a public key from `writers` and `_readers`.
   * Later revisions stay encrypted for the remaining readers.
   * Only a writer key can broadcast this update.
   */
  remove(publicKey: string) {
    this.ensureWriters()
    const isWriter = this.writers.includes(publicKey)
    const isReader = Array.isArray(this._readers) && this._readers.includes(publicKey)
    if (!isWriter && !isReader) return
    if (isWriter && this.writers.length === 1) throw new Error('A chat needs a writer.')
    const keep = (key: string) => key !== publicKey
    this.writers = this.writers.filter(keep)
    if (Array.isArray(this._readers)) this._readers = this._readers.filter(keep)
    this.syncOwners()
  }

  /**
   * Older chats stored writers only in `_owners`.
   * Copy that array the first time the writer list changes.
   */
  ensureWriters() {
    if (Array.isArray(this.writers)) return
    this.writers = Array.isArray(this._owners) ? this._owners.slice() : []
  }

  /** Point `_owners` at the bare-multisig array, or at the P2SH redeem script. */
  syncOwners() {
    // Deploy stores this class, not the constants above it. Bare multisig stops at 3 keys.
    if (this.writers.length <= 3) {
      this._owners = this.writers.slice()
      return
    }
    this._owners = ['OP_1', ...this.writers, `OP_${this.writers.length}`, 'OP_CHECKMULTISIG'].join(
      ' ',
    )
  }
}
