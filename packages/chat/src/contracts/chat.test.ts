import { ChatSc } from './chat'

const alice = '02alice'
const bob = '02bob'

describe('ChatSc', () => {
  it('sets owners and readers to the creator', () => {
    const chat = new ChatSc('room', alice)
    expect(chat.channelName).toBe('room')
    expect(chat.messages).toEqual([])
    expect(chat._owners).toEqual([alice])
    expect(chat._readers).toEqual([alice])
  })

  it('invite adds the key to owners and readers', () => {
    const chat = new ChatSc('room', alice)
    chat.invite(bob)
    expect(chat._owners).toEqual([alice, bob])
    expect(chat._readers).toEqual([alice, bob])
  })

  it('remove drops the key from owners and readers', () => {
    const chat = new ChatSc('room', alice)
    chat.invite(bob)
    chat.remove(bob)
    expect(chat._owners).toEqual([alice])
    expect(chat._readers).toEqual([alice])
  })

  it('remove of an unknown key leaves both lists unchanged', () => {
    const chat = new ChatSc('room', alice)
    chat.remove(bob)
    expect(chat._owners).toEqual([alice])
    expect(chat._readers).toEqual([alice])
  })

  it('post appends the JSON message string', () => {
    const chat = new ChatSc('room', alice)
    const message = JSON.stringify({ text: 'hi', publicKey: alice, time: '1' })
    chat.post(message)
    expect(chat.messages).toEqual([message])
  })
})
