import { BARE_MULTISIG_LIMIT, ChatSc, MAX_WRITERS } from './chat'

const alice = '02alice'
const bob = '02bob'
const carol = '02carol'
const dave = '02dave'

function redeemScript(keys: string[]) {
  return ['OP_1', ...keys, `OP_${keys.length}`, 'OP_CHECKMULTISIG'].join(' ')
}

describe('ChatSc', () => {
  it('keeps the writer limits in the class source that deploy stores', () => {
    const src = ChatSc.toString()
    expect(src).not.toContain('MAX_WRITERS')
    expect(src).not.toContain('BARE_MULTISIG_LIMIT')
    expect(src).toContain('length >= 15')
    expect(src).toContain('length <= 3')
    expect(MAX_WRITERS).toBe(15)
    expect(BARE_MULTISIG_LIMIT).toBe(3)
  })

  it('sets owners and readers to the creator', () => {
    const chat = new ChatSc('room', alice)
    expect(chat.channelName).toBe('room')
    expect(chat.messages).toEqual([])
    expect(chat.writers).toEqual([alice])
    expect(chat._owners).toEqual([alice])
    expect(chat._readers).toEqual([alice])
  })

  it('invite adds the key to owners and readers', () => {
    const chat = new ChatSc('room', alice)
    chat.invite(bob)
    expect(chat.writers).toEqual([alice, bob])
    expect(chat._owners).toEqual([alice, bob])
    expect(chat._readers).toEqual([alice, bob])
  })

  it('remove drops the key from owners and readers', () => {
    const chat = new ChatSc('room', alice)
    chat.invite(bob)
    chat.remove(bob)
    expect(chat.writers).toEqual([alice])
    expect(chat._owners).toEqual([alice])
    expect(chat._readers).toEqual([alice])
  })

  it('remove of an unknown key leaves both lists unchanged', () => {
    const chat = new ChatSc('room', alice)
    chat.remove(bob)
    expect(chat.writers).toEqual([alice])
    expect(chat._owners).toEqual([alice])
    expect(chat._readers).toEqual([alice])
  })

  it('post appends the JSON message string', () => {
    const chat = new ChatSc('room', alice)
    const message = JSON.stringify({ text: 'hi', publicKey: alice, time: '1' })
    chat.post(message)
    expect(chat.messages).toEqual([message])
  })

  it('uses a 1-of-n P2SH script once there are more than 3 writers', () => {
    const chat = new ChatSc('room', alice)
    chat.invite(bob)
    chat.invite(carol)
    expect(chat._owners).toEqual([alice, bob, carol])

    chat.invite(dave)
    const writers = [alice, bob, carol, dave]
    expect(chat.writers).toEqual(writers)
    expect(chat._readers).toEqual(writers)
    expect(chat._owners).toBe(redeemScript(writers))

    const message = JSON.stringify({ text: 'hi', publicKey: alice, time: '1' })
    chat.post(message)
    expect(chat.messages).toEqual([message])

    chat.remove(dave)
    expect(chat.writers).toEqual([alice, bob, carol])
    expect(chat._owners).toEqual([alice, bob, carol])
    expect(chat._readers).toEqual([alice, bob, carol])
  })

  it('keeps readers and writers independent', () => {
    const chat = new ChatSc('room', alice)
    chat.addReader(bob)
    expect(chat._readers).toEqual([alice, bob])
    expect(chat.writers).toEqual([alice])
    expect(chat._owners).toEqual([alice])

    chat.addWriter(carol)
    chat.addWriter(dave)
    chat.addWriter('02erin')
    expect(chat.writers).toEqual([alice, carol, dave, '02erin'])
    expect(chat._readers).toEqual([alice, bob])
    expect(chat._owners).toBe(redeemScript(chat.writers))
  })

  it('refuses a 16th writer and refuses to remove the last one', () => {
    const chat = new ChatSc('room', alice)
    for (let i = 0; i < 14; i += 1) chat.invite(`02${i}`)
    expect(chat.writers).toHaveLength(15)
    expect(typeof chat._owners).toBe('string')
    expect(String(chat._owners).startsWith('OP_1 ')).toBe(true)
    expect(String(chat._owners).endsWith(' OP_15 OP_CHECKMULTISIG')).toBe(true)

    const owners = chat._owners
    expect(() => chat.invite('02extra')).toThrow('A chat can have at most 15 writers.')
    expect(chat.writers).toHaveLength(15)
    expect(chat._owners).toBe(owners)

    const solo = new ChatSc('room', alice)
    expect(() => solo.remove(alice)).toThrow('A chat needs a writer.')
    expect(solo.writers).toEqual([alice])
  })

  it('copies an older owner array into writers on the next invite', () => {
    class LegacyChat extends ChatSc {
      dropLists() {
        this.writers = undefined as unknown as string[]
        this._readers = undefined as unknown as string[]
      }
    }

    const chat = new LegacyChat('room', alice)
    chat.dropLists()
    chat.invite(bob)
    expect(chat.writers).toEqual([alice, bob])
    expect(chat._owners).toEqual([alice, bob])
    expect(chat._readers).toEqual([alice, bob])
  })
})
