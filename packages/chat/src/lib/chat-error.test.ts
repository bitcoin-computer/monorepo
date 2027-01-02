import { chatErrorMessage, isMissingChatModule, MISSING_CHAT_MODULE } from './chat-error'

describe('missing chat module', () => {
  it('recognizes RPC code -5 and the missing-transaction message', () => {
    expect(isMissingChatModule(new Error('No such mempool or blockchain transaction'))).toBe(true)
    expect(isMissingChatModule(Object.assign(new Error('Request failed'), { code: -5 }))).toBe(true)
    expect(
      isMissingChatModule({
        response: { data: { error: { code: -5, message: 'No such mempool or blockchain transaction' } } },
      }),
    ).toBe(true)
    expect(isMissingChatModule(new Error('A chat can have at most 15 writers.'))).toBe(false)
  })

  it('replaces the raw RPC error and leaves other messages', () => {
    expect(chatErrorMessage(new Error('No such mempool or blockchain transaction abc'))).toBe(
      MISSING_CHAT_MODULE,
    )
    expect(chatErrorMessage(new Error('A public key is required.'))).toBe('A public key is required.')
    expect(MISSING_CHAT_MODULE.includes('No such mempool')).toBe(false)
  })
})
