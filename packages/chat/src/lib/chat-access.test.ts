import {
  canReadChat,
  isDecryptionFailure,
  isListedChat,
  readerCount,
} from './chat-access'

const alice = '02alice'
const bob = '02bob'

describe('chat access', () => {
  it('detects a decryption failure', () => {
    expect(isDecryptionFailure(new Error('Decryption failure'))).toBe(true)
    expect(isDecryptionFailure('Decryption failure')).toBe(true)
    expect(isDecryptionFailure(new Error('Not a valid chat'))).toBe(false)
    expect(isDecryptionFailure(null)).toBe(false)
  })

  it('treats a reader list as the decrypt rule', () => {
    expect(canReadChat({ _readers: [alice, bob] }, alice)).toBe(true)
    expect(canReadChat({ _readers: [bob] }, alice)).toBe(false)
    expect(canReadChat({ _owners: [alice] }, alice)).toBe(true)
    expect(canReadChat({ _owners: [bob] }, alice)).toBe(true)
  })

  it('lists private chats for readers and legacy chats for owners', () => {
    expect(isListedChat({ _readers: [alice], _owners: [bob] }, alice)).toBe(true)
    expect(isListedChat({ _readers: [bob], _owners: [alice] }, alice)).toBe(false)
    expect(isListedChat({ _owners: [alice] }, alice)).toBe(true)
    expect(isListedChat({ _owners: [bob] }, alice)).toBe(false)
    expect(isListedChat({ _owners: alice }, alice)).toBe(true)
  })

  it('counts readers, then owners', () => {
    expect(readerCount({ _readers: [alice, bob], _owners: [alice] })).toBe(2)
    expect(readerCount({ _owners: [alice, bob] })).toBe(2)
    expect(readerCount({ _owners: alice })).toBe(1)
    expect(readerCount({})).toBe(0)
  })
})
