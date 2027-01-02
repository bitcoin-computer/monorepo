import { Contract } from '@bitcoin-computer/lib'

/** Bare multisig is standard for at most this many keys. */
export const BARE_MULTISIG_LIMIT = 3

/** A 1-of-n P2SH redeem script of compressed keys fits this many writers. */
export const MAX_WRITERS = 15

/**
 * Soft cap on messages in one segment.
 * `post` inlines this number. `computer.deploy` stores the class, not this constant.
 */
export const MESSAGE_CAP = 50

/** State of a segment after the previous head. `prev` is that head's revision. */
export type ChatSegmentState = {
  channelName: string
  messages: string[]
  owners: string | string[]
  readers?: string[]
}

/**
 * One segment of a chat.
 *
 * `messages` are the text of this segment only. Sender, time, and identity are
 * the signer, block time, and revision of the update that appended the text.
 * `prev` is the revision of the previous segment's head. A segment is a new
 * object, so it has its own root. The first segment leaves `prev` unset.
 *
 * Writers are the keys in `_owners`. Readers are `_readers` when that list is
 * set. A new chat is private: `_readers` is the creator. Pass `false` to leave
 * `_readers` unset, which keeps the chat public and its metadata in the clear.
 * There is no second participant list and no stored visibility flag. A stored
 * `writers` array that disagrees with `_owners` is a sync error.
 *
 * `_owners` is an array for 1–3 keys (bare multisig) and the ASM of a 1-of-n
 * P2SH redeem script from 4 through 15 keys (`OP_1 <keys> OP_n OP_CHECKMULTISIG`).
 * This is not a threshold signature.
 */
export class ChatSc extends Contract {
  messages!: string[]
  channelName!: string
  prev?: string
  _owners!: string | string[]
  _readers?: string[]

  constructor(channelName: string, publicKey: string, isPrivate?: boolean)
  constructor(prev: string, state: ChatSegmentState)
  constructor(
    channelNameOrPrev: string,
    publicKeyOrState: string | ChatSegmentState,
    isPrivate?: boolean,
  ) {
    if (publicKeyOrState !== null && typeof publicKeyOrState === 'object') {
      const state = publicKeyOrState
      const owners = state.owners
      const fields: Record<string, unknown> = {
        channelName: state.channelName,
        messages: Array.isArray(state.messages) ? state.messages.slice() : [],
        _owners: Array.isArray(owners) ? owners.slice() : owners,
      }
      if (typeof channelNameOrPrev === 'string' && channelNameOrPrev) fields.prev = channelNameOrPrev
      if (Array.isArray(state.readers)) fields._readers = state.readers.slice()
      super(fields)
      return
    }

    const fields: {
      messages: string[]
      channelName: string
      _owners: string[]
      _readers?: string[]
    } = {
      messages: [],
      channelName: channelNameOrPrev,
      _owners: [publicKeyOrState],
    }
    // false leaves `_readers` unset. Omitted stays private, matching existing chats.
    if (isPrivate !== false) fields._readers = [publicKeyOrState]
    super(fields)
  }

  /**
   * Append one message.
   * At the cap, return a new segment that holds only the new message.
   * The app broadcasts that segment with `new ChatSc`, so this object stays the previous head.
   */
  post(message: string): ChatSc | undefined {
    this.guardWriters()
    if (!Array.isArray(this.messages)) this.messages = []
    if (this.messages.length >= 50) {
      const owners = this._owners
      const readers = Array.isArray(this._readers) ? this._readers.slice() : undefined
      return new ChatSc(this._rev, {
        channelName: this.channelName,
        messages: [message],
        owners: Array.isArray(owners) ? owners.slice() : owners,
        ...(readers ? { readers } : {}),
      })
    }
    this.messages.push(message)
  }

  /**
   * Add a public key as a writer and a reader.
   * On a private chat, a new reader is a new segment with empty messages.
   * The previous segment stays encrypted for the previous readers.
   */
  invite(publicKey: string): ChatSc | undefined {
    if (!publicKey) throw new Error('A public key is required.')
    this.guardWriters()
    const readers = Array.isArray(this._readers) ? this._readers.slice() : undefined
    if (readers && !readers.includes(publicKey)) {
      const keys = this.writerKeys()
      if (!keys.includes(publicKey)) {
        if (keys.length >= 15) throw new Error('A chat can have at most 15 writers.')
        keys.push(publicKey)
      }
      readers.push(publicKey)
      return new ChatSc(this._rev, {
        channelName: this.channelName,
        messages: [],
        owners: this.ownerValue(keys),
        readers,
      })
    }
    this.addWriter(publicKey)
    this.addReader(publicKey)
  }

  /** Let a public key sync the chat without granting a write. */
  addReader(publicKey: string) {
    if (!publicKey) throw new Error('A public key is required.')
    this.guardWriters()
    if (!Array.isArray(this._readers)) {
      const owners = this._owners
      this._readers = Array.isArray(owners) ? owners.slice() : this.writerKeys().slice()
    }
    if (!this._readers.includes(publicKey)) this._readers.push(publicKey)
  }

  /**
   * Grant a write without granting read access.
   * The 4th writer switches `_owners` to a P2SH script. At most 15 writers.
   */
  addWriter(publicKey: string) {
    if (!publicKey) throw new Error('A public key is required.')
    this.guardWriters()
    const keys = this.writerKeys()
    if (keys.includes(publicKey)) return
    if (keys.length >= 15) throw new Error('A chat can have at most 15 writers.')
    keys.push(publicKey)
    this.applyOwners(keys)
  }

  /**
   * Drop a public key from writers and readers.
   * Later revisions stay encrypted for the remaining readers.
   */
  remove(publicKey: string) {
    this.guardWriters()
    const keys = this.writerKeys()
    const readers = Array.isArray(this._readers) ? this._readers.slice() : undefined
    const isWriter = keys.includes(publicKey)
    const isReader = readers?.includes(publicKey) ?? false
    if (!isWriter && !isReader) return
    if (isWriter && keys.length === 1) throw new Error('A chat needs a writer.')
    if (isWriter) this.applyOwners(keys.filter((key) => key !== publicKey))
    if (readers) this._readers = readers.filter((key) => key !== publicKey)
  }

  /** Keys that can write. Read from `_owners`, which is an array or a redeem script. */
  writerKeys(): string[] {
    const owners = this._owners
    if (Array.isArray(owners)) return owners.slice()
    if (typeof owners !== 'string' || owners === '') return []
    if (!owners.includes(' ')) return [owners]
    return owners.split(' ').filter((part) => part !== '' && !part.startsWith('OP_'))
  }

  /** Bare-multisig array, or the 1-of-n redeem script once there are more than 3 keys. */
  ownerValue(keys: string[]): string | string[] {
    if (keys.length <= 3) return keys.slice()
    return ['OP_1', ...keys, `OP_${keys.length}`, 'OP_CHECKMULTISIG'].join(' ')
  }

  /** A stored writer list that does not match `_owners` cannot be updated. */
  guardWriters() {
    const legacy = this as { writers?: string[] }
    if (!Array.isArray(legacy.writers)) return
    const keys = this.writerKeys()
    const same =
      legacy.writers.length === keys.length && legacy.writers.every((key, index) => key === keys[index])
    if (!same) throw new Error('Writers and owners disagree.')
  }

  applyOwners(keys: string[]) {
    const legacy = this as { writers?: string[] }
    if (Array.isArray(legacy.writers)) delete legacy.writers
    this._owners = this.ownerValue(keys)
  }
}

/** First segment. `false` omits `_readers`, so the metadata stays in the clear. */
export function createChatExpression(name: string, publicKey: string, isPrivate: boolean): string {
  return `new ChatSc(${JSON.stringify(name)}, ${JSON.stringify(publicKey)}, ${isPrivate})`
}

/** Same owner script as `ChatSc.ownerValue`. The UI cannot call the method on a synced object. */
export function ownersForKeys(keys: string[]): string | string[] {
  if (keys.length <= BARE_MULTISIG_LIMIT) return keys.slice()
  return ['OP_1', ...keys, `OP_${keys.length}`, 'OP_CHECKMULTISIG'].join(' ')
}
