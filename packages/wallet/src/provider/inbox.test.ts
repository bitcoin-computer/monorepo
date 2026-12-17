import { describe, expect, it } from 'vitest'
import { createParentInbox } from './inbox'

function event(id: string): MessageEvent {
  return { data: { id } } as MessageEvent
}

describe('parent inbox', () => {
  it('holds requests until the drawer is unlocked, then delivers them in order', () => {
    const inbox = createParentInbox()
    const seen: string[] = []
    inbox.push(event('1'))
    inbox.push(event('2'))
    inbox.bind((message) => {
      seen.push((message.data as { id: string }).id)
    })
    inbox.push(event('3'))
    expect(seen).toEqual(['1', '2', '3'])
  })

  it('holds new requests while the drawer is locked again', () => {
    const inbox = createParentInbox()
    const seen: string[] = []
    inbox.bind((message) => {
      seen.push((message.data as { id: string }).id)
    })
    inbox.bind(null)
    inbox.push(event('4'))
    expect(seen).toEqual([])
    inbox.bind((message) => {
      seen.push((message.data as { id: string }).id)
    })
    expect(seen).toEqual(['4'])
  })
})
