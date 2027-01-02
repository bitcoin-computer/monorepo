import { Contract } from '@bitcoin-computer/lib'

/**
 * Chat stored on Bitcoin Computer.
 *
 * `messages` are JSON strings `{ text, publicKey, time }`.
 * `_owners` can broadcast `post`, `invite`, and `remove`.
 * `_readers` can sync the chat. Anyone else gets "Decryption failure".
 * Sync the object, then call these methods. No extra setup.
 */
export class ChatSc extends Contract {
  messages!: string[]
  channelName!: string
  _owners!: string[]
  _readers!: string[]

  constructor(channelName: string, publicKey: string) {
    super({
      messages: [],
      channelName,
      _owners: [publicKey],
      _readers: [publicKey],
    })
  }

  /** Append one JSON message string. */
  post(message: string) {
    this.messages.push(message)
  }

  /** Add a public key as an owner and a reader, so they can post and sync. */
  invite(publicKey: string) {
    this._owners.push(publicKey)
    this._readers.push(publicKey)
  }

  /**
   * Remove a public key from `_owners` and `_readers`.
   * Later revisions stay encrypted for the remaining readers.
   * Only an `_owners` key can broadcast this update.
   */
  remove(publicKey: string) {
    const isNotPublicKey = (key: string) => key !== publicKey
    this._readers = this._readers.filter(isNotPublicKey)
    this._owners = this._owners.filter(isNotPublicKey)
  }
}
