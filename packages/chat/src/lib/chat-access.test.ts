import { ChatSc } from '../contracts/chat'
import {
  canReadChat,
  isChatSc,
  isDecryptionFailure,
  isListedChat,
  isPrivateChat,
  readerCount,
  visibleChats,
  writerKeys,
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

  it('treats a reader list as private and a missing list as public', () => {
    expect(isPrivateChat({ _readers: [alice] })).toBe(true)
    expect(isPrivateChat({ _readers: [] })).toBe(true)
    expect(isPrivateChat({ _owners: [alice] })).toBe(false)
    expect(isPrivateChat({})).toBe(false)
  })

  it('recognizes a chat by its class or by a channel and string messages', () => {
    expect(isChatSc(new ChatSc('room', alice, false))).toBe(true)
    expect(isChatSc({ channelName: 'room', messages: ['hi'] })).toBe(true)
    expect(isChatSc({ channelName: 'room', messages: [1] })).toBe(false)
    expect(isChatSc({ n: 1 })).toBe(false)
    expect(isChatSc(null)).toBe(false)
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

  it('hides a segment that a newer segment continues', () => {
    const older = { _id: 'old', _rev: 'rev-old' }
    const newer = { _id: 'new', _rev: 'rev-new', prev: 'rev-old' }
    const fork = { _id: 'fork', _rev: 'rev-fork' }
    expect(visibleChats([older, newer, fork])).toEqual([newer, fork])
    expect(visibleChats([fork])).toEqual([fork])
  })

  it('reads writer keys from the writers list or from a P2SH script', () => {
    const carol = `02${'ab'.repeat(32)}`
    const dave = `03${'cd'.repeat(32)}`
    const script = `OP_1 ${carol} ${dave} OP_2 OP_CHECKMULTISIG`
    expect(writerKeys({ writers: [alice], _owners: script })).toEqual([alice])
    expect(writerKeys({ _owners: script })).toEqual([carol, dave])
    expect(readerCount({ _owners: script })).toBe(2)
    expect(readerCount({ _readers: [alice], writers: [carol, dave] })).toBe(3)
    expect(isListedChat({ _owners: script }, carol)).toBe(true)
    expect(isListedChat({ _owners: script }, alice)).toBe(false)
  })
})
