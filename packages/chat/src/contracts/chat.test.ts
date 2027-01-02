import {
  BARE_MULTISIG_LIMIT,
  ChatSc,
  createChatExpression,
  MAX_WRITERS,
  MESSAGE_CAP,
  ownersForKeys,
} from './chat'

const alice = '02alice'
const bob = '02bob'
const carol = '02carol'
const dave = '02dave'

function redeemScript(keys: string[]) {
  return ['OP_1', ...keys, `OP_${keys.length}`, 'OP_CHECKMULTISIG'].join(' ')
}

describe('ChatSc', () => {
  it('keeps the writer limits and the message cap in the class source that deploy stores', () => {
    const src = ChatSc.toString()
    expect(src).not.toContain('MAX_WRITERS')
    expect(src).not.toContain('BARE_MULTISIG_LIMIT')
    expect(src).not.toContain('MESSAGE_CAP')
    expect(src).toContain('length >= 15')
    expect(src).toContain('length <= 3')
    expect(src).toContain('length >= 50')
    expect(MAX_WRITERS).toBe(15)
    expect(BARE_MULTISIG_LIMIT).toBe(3)
    expect(MESSAGE_CAP).toBe(50)
  })

  it('sets owners and readers to the creator', () => {
    const chat = new ChatSc('room', alice)
    expect(chat.channelName).toBe('room')
    expect(chat.messages).toEqual([])
    expect(chat.prev).toBeUndefined()
    expect(chat.writerKeys()).toEqual([alice])
    expect(chat._owners).toEqual([alice])
    expect(chat._readers).toEqual([alice])

    const chosen = new ChatSc('room', alice, true)
    expect(chosen._readers).toEqual([alice])
    expect(chosen._owners).toEqual([alice])
  })

  it('leaves a public chat without readers', () => {
    const chat = new ChatSc('room', alice, false)
    expect(chat.channelName).toBe('room')
    expect(chat.messages).toEqual([])
    expect(chat.prev).toBeUndefined()
    expect(chat._owners).toEqual([alice])
    expect(chat._readers).toBeUndefined()
    expect(chat.writerKeys()).toEqual([alice])
  })

  it('records public or private in the creation expression', () => {
    expect(createChatExpression('room', alice, true)).toBe(
      `new ChatSc(${JSON.stringify('room')}, ${JSON.stringify(alice)}, true)`,
    )
    expect(createChatExpression('say "hi"', alice, false)).toBe(
      `new ChatSc(${JSON.stringify('say "hi"')}, ${JSON.stringify(alice)}, false)`,
    )
  })

  it('links a segment to the previous revision', () => {
    const next = new ChatSc('rev-1', {
      channelName: 'room',
      messages: ['hi'],
      owners: [alice, bob],
      readers: [alice, bob],
    })
    expect(next.prev).toBe('rev-1')
    expect(next.channelName).toBe('room')
    expect(next.messages).toEqual(['hi'])
    expect(next._owners).toEqual([alice, bob])
    expect(next._readers).toEqual([alice, bob])
    expect(next.writerKeys()).toEqual([alice, bob])
  })

  it('invite of a new reader starts a segment and leaves the previous head', () => {
    const chat = new ChatSc('room', alice)
    chat.post('secret')
    const next = chat.invite(bob)
    expect(next).toBeInstanceOf(ChatSc)
    expect(next?.prev).toBe(chat._rev)
    expect(next?.messages).toEqual([])
    expect(next?.channelName).toBe('room')
    expect(next?.writerKeys()).toEqual([alice, bob])
    expect(next?._owners).toEqual([alice, bob])
    expect(next?._readers).toEqual([alice, bob])
    expect(chat.messages).toEqual(['secret'])
    expect(chat._owners).toEqual([alice])
    expect(chat._readers).toEqual([alice])
  })

  it('invite of someone who can already read stays on this segment', () => {
    const chat = new ChatSc('room', alice)
    chat.addReader(bob)
    const next = chat.invite(bob)
    expect(next).toBeUndefined()
    expect(chat.writerKeys()).toEqual([alice, bob])
    expect(chat._owners).toEqual([alice, bob])
    expect(chat._readers).toEqual([alice, bob])
  })

  it('remove drops the key from owners and readers', () => {
    const chat = new ChatSc('room', alice).invite(bob) as ChatSc
    chat.remove(bob)
    expect(chat.writerKeys()).toEqual([alice])
    expect(chat._owners).toEqual([alice])
    expect(chat._readers).toEqual([alice])
  })

  it('remove of an unknown key leaves both lists unchanged', () => {
    const chat = new ChatSc('room', alice)
    chat.remove(bob)
    expect(chat.writerKeys()).toEqual([alice])
    expect(chat._owners).toEqual([alice])
    expect(chat._readers).toEqual([alice])
  })

  it('post appends on this segment until the cap', () => {
    const chat = new ChatSc('room', alice)
    expect(chat.post('hi')).toBeUndefined()
    expect(chat.messages).toEqual(['hi'])

    for (let i = chat.messages.length; i < MESSAGE_CAP; i += 1) {
      expect(chat.post(String(i))).toBeUndefined()
    }
    expect(chat.messages).toHaveLength(MESSAGE_CAP)

    const next = chat.post('overflow')
    expect(next).toBeInstanceOf(ChatSc)
    expect(next?.prev).toBe(chat._rev)
    expect(next?.messages).toEqual(['overflow'])
    expect(next?._owners).toEqual(chat._owners)
    expect(next?._readers).toEqual(chat._readers)
    expect(chat.messages).toHaveLength(MESSAGE_CAP)
    expect(chat.messages).not.toContain('overflow')
  })

  it('uses a 1-of-n P2SH script once a private invite reaches 4 writers', () => {
    let chat = new ChatSc('room', alice)
    chat = chat.invite(bob) as ChatSc
    chat = chat.invite(carol) as ChatSc
    expect(chat.writerKeys()).toEqual([alice, bob, carol])
    expect(chat._owners).toEqual([alice, bob, carol])

    const next = chat.invite(dave)
    const writers = [alice, bob, carol, dave]
    expect(next).toBeInstanceOf(ChatSc)
    expect(next?.prev).toBe(chat._rev)
    expect(next?.writerKeys()).toEqual(writers)
    expect(next?._readers).toEqual(writers)
    expect(next?._owners).toBe(redeemScript(writers))
    expect(chat._owners).toEqual([alice, bob, carol])

    expect(next?.post('hi')).toBeUndefined()
    expect(next?.messages).toEqual(['hi'])

    next?.remove(dave)
    expect(next?.writerKeys()).toEqual([alice, bob, carol])
    expect(next?._owners).toEqual([alice, bob, carol])
    expect(next?._readers).toEqual([alice, bob, carol])
  })

  it('switches owners to a P2SH script when addWriter passes 3 keys', () => {
    const chat = new ChatSc('room', alice)
    chat.addWriter(bob)
    chat.addWriter(carol)
    expect(chat._owners).toEqual([alice, bob, carol])
    chat.addWriter(dave)
    const writers = [alice, bob, carol, dave]
    expect(chat.writerKeys()).toEqual(writers)
    expect(chat._owners).toBe(ownersForKeys(writers))
    expect(chat._owners).toBe(redeemScript(writers))
    chat.remove(dave)
    expect(chat._owners).toEqual([alice, bob, carol])
  })

  it('keeps readers and writers independent', () => {
    const chat = new ChatSc('room', alice)
    chat.addReader(bob)
    expect(chat._readers).toEqual([alice, bob])
    expect(chat.writerKeys()).toEqual([alice])
    expect(chat._owners).toEqual([alice])

    chat.addWriter(carol)
    chat.addWriter(dave)
    chat.addWriter('02erin')
    expect(chat.writerKeys()).toEqual([alice, carol, dave, '02erin'])
    expect(chat._readers).toEqual([alice, bob])
    expect(chat._owners).toBe(redeemScript(chat.writerKeys()))
  })

  it('refuses a 16th writer and refuses to remove the last one', () => {
    const chat = new ChatSc('room', alice)
    for (let i = 0; i < 14; i += 1) chat.addWriter(`02${i}`)
    expect(chat.writerKeys()).toHaveLength(15)
    expect(typeof chat._owners).toBe('string')
    expect(String(chat._owners).startsWith('OP_1 ')).toBe(true)
    expect(String(chat._owners).endsWith(' OP_15 OP_CHECKMULTISIG')).toBe(true)

    const owners = chat._owners
    expect(() => chat.invite('02extra')).toThrow('A chat can have at most 15 writers.')
    expect(chat.writerKeys()).toHaveLength(15)
    expect(chat._owners).toBe(owners)
    expect(chat._readers).toEqual([alice])

    const solo = new ChatSc('room', alice)
    expect(() => solo.remove(alice)).toThrow('A chat needs a writer.')
    expect(solo.writerKeys()).toEqual([alice])
  })

  it('invites on a public chat without starting a segment', () => {
    const chat = new ChatSc('room', alice, false)
    for (let i = chat.messages.length; i < MESSAGE_CAP; i += 1) chat.post(String(i))
    const next = chat.post('overflow')
    expect(next?.prev).toBe(chat._rev)
    expect(next?.messages).toEqual(['overflow'])
    expect(next?._readers).toBeUndefined()
    expect(next?._owners).toEqual([alice])

    const room = new ChatSc('room', alice, false)
    expect(room.invite(bob)).toBeUndefined()
    expect(room._owners).toEqual([alice, bob])
    expect(room._readers).toEqual([alice, bob])
  })

  it('rejects an update when a stored writer list disagrees with owners', () => {
    class Split extends ChatSc {
      skew() {
        ;(this as { writers?: string[] }).writers = [bob]
      }
    }

    const chat = new Split('room', alice)
    chat.skew()
    expect(() => chat.addWriter(carol)).toThrow('Writers and owners disagree.')
    expect(chat._owners).toEqual([alice])
    expect(chat.writerKeys()).toEqual([alice])
  })

  it('drops a writer list that already matches owners', () => {
    class LegacyChat extends ChatSc {
      copy() {
        ;(this as { writers?: string[] }).writers = [alice]
      }
    }

    const chat = new LegacyChat('room', alice)
    chat.copy()
    chat.addWriter(bob)
    expect(chat._owners).toEqual([alice, bob])
    expect(chat._readers).toEqual([alice])
    expect((chat as { writers?: string[] }).writers).toBeUndefined()
  })

  it('invites from an owner array when readers were not stored', () => {
    const chat = new ChatSc('room', alice, false)
    expect(chat.invite(bob)).toBeUndefined()
    expect(chat.writerKeys()).toEqual([alice, bob])
    expect(chat._owners).toEqual([alice, bob])
    expect(chat._readers).toEqual([alice, bob])
  })
})
