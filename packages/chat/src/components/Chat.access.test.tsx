import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ComputerContext, Modal, UtilsContext } from '@bitcoin-computer/components'
import type { Computer } from '@bitcoin-computer/lib'
import { MemoryRouter } from 'react-router-dom'

import { Chat } from './Chat'

const alice = '02alice'
const bob = '02bob'

function renderChat(overrides: Partial<Computer>) {
  const computer = {
    getPublicKey: () => alice,
    subscribe: async () => () => {},
    ...overrides,
  } as Computer

  return render(
    <UtilsContext.UtilsProvider>
      <ComputerContext.Provider value={computer}>
        <MemoryRouter>
          <Chat chatId="chat-1" />
        </MemoryRouter>
      </ComputerContext.Provider>
    </UtilsContext.UtilsProvider>,
  )
}

describe('Chat access', () => {
  afterEach(() => {
    // The invite dialog lives in a module store. Close it before the next render.
    Modal.hideModal('add-user-modal')
  })

  it('shows a private state when sync cannot decrypt', async () => {
    renderChat({
      latest: async () => 'rev',
      sync: async () => {
        throw new Error('Decryption failure')
      },
    })

    expect(await screen.findByRole('heading', { name: 'Private chat' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      "You don't have access to this conversation.",
    )
  })

  it('shows a private state when the key is not a reader', async () => {
    renderChat({
      latest: async () => 'rev',
      sync: async () =>
        ({
          channelName: 'Room',
          messages: [],
          _owners: [alice],
          _readers: [bob],
        }) as never,
    })

    expect(await screen.findByRole('heading', { name: 'Private chat' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Room' })).not.toBeInTheDocument()
  })

  it('shows the thread and the reader count when the key can read', async () => {
    renderChat({
      latest: async () => 'rev',
      sync: async () =>
        ({
          channelName: 'Room',
          messages: [JSON.stringify({ text: 'hi', publicKey: bob, time: '1' })],
          _owners: [alice],
          _readers: [alice, bob],
        }) as never,
    })

    expect(await screen.findByRole('heading', { name: 'Room' })).toBeInTheDocument()
    expect(screen.getByText('Private')).toBeInTheDocument()
    expect(screen.getByText('2 participants')).toBeInTheDocument()
    expect(screen.getByText('hi')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Message' })).toBeEnabled()
  })

  it('keeps a legacy public chat readable', async () => {
    renderChat({
      latest: async () => 'rev',
      sync: async () =>
        ({
          channelName: 'Room',
          messages: [],
          _owners: [alice],
        }) as never,
    })

    expect(await screen.findByRole('heading', { name: 'Room' })).toBeInTheDocument()
    expect(screen.getByText('1 participant')).toBeInTheDocument()
    expect(screen.queryByText('Private')).not.toBeInTheDocument()
  })

  it('shows an error in the invite dialog when the chat already has 15 writers', async () => {
    const writers = [alice, ...Array.from({ length: 14 }, (_, index) => `02writer${index}`)]
    renderChat({
      latest: async () => 'rev',
      sync: async () =>
        ({
          channelName: 'Room',
          messages: [],
          writers,
          _owners: `OP_1 ${writers.join(' ')} OP_15 OP_CHECKMULTISIG`,
          _readers: [alice],
        }) as never,
    })

    expect(await screen.findByRole('heading', { name: 'Room' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add user' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This chat already has 15 writers.')
    expect(screen.getByRole('button', { name: 'Invite' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Close modal' }))
  })

  it('loads the previous segment when Load more is pressed', async () => {
    const synced: string[] = []
    const sync = async (rev: string) => {
      synced.push(rev)
      if (rev === 'older') {
        return {
          _id: 'older-chat',
          _rev: 'older',
          channelName: 'Room',
          messages: ['first'],
          _owners: [alice],
          _readers: [alice],
        } as never
      }
      return {
        _id: 'chat-1',
        _rev: 'head',
        channelName: 'Room',
        messages: ['second'],
        prev: 'older',
        _owners: [alice],
        _readers: [alice],
      } as never
    }

    renderChat({
      latest: async () => 'head',
      sync,
    })

    expect(await screen.findByText('second')).toBeInTheDocument()
    expect(screen.queryByText('first')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await screen.findByText('first')).toBeInTheDocument()
    expect(screen.getByText('second')).toBeInTheDocument()
    expect(synced).toContain('older')
  })

  it('shows an invalid state for other load errors', async () => {
    renderChat({
      latest: async () => {
        throw new Error('missing')
      },
      sync: async () => ({}) as never,
    })

    expect(await screen.findByRole('heading', { name: 'Not a valid chat' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Not a valid chat')
  })
})
