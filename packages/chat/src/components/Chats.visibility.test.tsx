import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ComputerContext, Modal, UtilsContext } from '@bitcoin-computer/components'
import type { Computer } from '@bitcoin-computer/lib'
import { MemoryRouter } from 'react-router-dom'
import { toast } from 'sonner'

import { Chats } from './Chats'

const alice = '02alice'

function renderChats(overrides: object = {}) {
  const computer = {
    getPublicKey: () => alice,
    getOUTXOs: async () => [],
    streamTXOs: async () => () => {},
    ...overrides,
  } as unknown as Computer

  return render(
    <UtilsContext.UtilsProvider>
      <ComputerContext.Provider value={computer}>
        <MemoryRouter>
          <Chats />
        </MemoryRouter>
      </ComputerContext.Provider>
    </UtilsContext.UtilsProvider>,
  )
}

describe('chat visibility', () => {
  afterEach(() => {
    Modal.hideModal('new-chat-modal')
    toast.dismiss()
  })

  it('marks only private chats in the list', async () => {
    renderChats({
      getOUTXOs: async () => ['rev-secret', 'rev-open'],
      sync: async (rev: string) => {
        if (rev === 'rev-open') {
          return {
            _id: 'open',
            _rev: 'rev-open',
            channelName: 'Open',
            messages: [],
            _owners: [alice],
          } as never
        }
        return {
          _id: 'secret',
          _rev: 'rev-secret',
          channelName: 'Secret',
          messages: [],
          _owners: [alice],
          _readers: [alice],
        } as never
      },
    })

    const secret = await screen.findByRole('button', { name: /Secret/ })
    const open = screen.getByRole('button', { name: /Open No messages yet/ })
    expect(within(secret).getByText('Private')).toBeInTheDocument()
    expect(within(open).queryByText('Private')).not.toBeInTheDocument()
  })

  it('defaults the create dialog to private and can create a public chat', async () => {
    const created: unknown[][] = []
    const broadcast = vi.fn()
    renderChats({
      new: async (_ctor: unknown, args: unknown[]) => {
        created.push(args)
        return { _id: 'created', channelName: 'Room', messages: [], _owners: [alice] } as never
      },
      encode: async () => {
        throw new Error('encode should not broadcast a chat')
      },
      broadcast,
    })

    await userEvent.click(screen.getByRole('button', { name: 'Create new chat' }))
    expect(await screen.findByRole('radio', { name: 'Private' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Public' })).not.toBeChecked()
    expect(
      screen.getByText('Only you can read this chat until you invite someone.'),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('radio', { name: 'Public' }))
    expect(screen.getByText('Anyone who knows the revision can read this chat.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close modal' }))

    await userEvent.click(screen.getByRole('button', { name: 'Create new chat' }))
    expect(await screen.findByRole('radio', { name: 'Private' })).toBeChecked()
    await userEvent.type(screen.getByLabelText('Channel Name'), 'Room')
    await userEvent.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => {
      expect(created).toEqual([['Room', alice, true]])
    })
    expect(broadcast).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Create new chat' }))
    await userEvent.type(screen.getByLabelText('Channel Name'), 'say "hi"')
    await userEvent.click(await screen.findByRole('radio', { name: 'Public' }))
    await userEvent.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => {
      expect(created).toEqual([
        ['Room', alice, true],
        ['say "hi"', alice, false],
      ])
    })
  })

  it('shows a readable error when the chat module is not on this chain', async () => {
    renderChats({
      new: async () => {
        throw Object.assign(new Error('Request failed with status code 500'), {
          response: { data: { error: 'No such mempool or blockchain transaction' } },
        })
      },
    })

    await userEvent.click(screen.getByRole('button', { name: 'Create new chat' }))
    await userEvent.type(screen.getByLabelText('Channel Name'), 'Room')
    await userEvent.click(screen.getByRole('button', { name: 'Create' }))
    expect(
      await screen.findByText(
        'Chat module not found on this node. Redeploy the ChatSc contract or update VITE_CHAT_MOD_SPEC.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/No such mempool/)).not.toBeInTheDocument()
  })
})

const bob = '02bob'

function publicChat(id: string, name: string, messages: string[] = []) {
  return {
    _id: id,
    _rev: `rev-${id}`,
    channelName: name,
    messages,
    _owners: [bob],
  }
}

describe('open a public chat', () => {
  it('syncs a revision and opens a public chat', async () => {
    const synced: string[] = []
    let finishFetch: (revs: string[]) => void = () => {}
    const fetchGate = new Promise<string[]>((resolve) => {
      finishFetch = resolve
    })
    const stream: { emit: ((event: { rev: string }) => Promise<void>) | null } = { emit: null }

    renderChats({
      getOUTXOs: () => fetchGate,
      latest: async () => 'rev-room',
      sync: async (rev: string) => {
        synced.push(rev)
        if (rev === 'rev-room') return publicChat('room', 'Room', ['hello'])
        if (rev === 'rev-room-2') return publicChat('room', 'Room', ['hello', 'again'])
        if (rev === 'rev-other') return publicChat('other', 'Other')
        if (rev === 'rev-locked') throw new Error('Decryption failure')
        throw new Error('missing')
      },
      streamTXOs: async (
        _query: unknown,
        onEvent: (event: { rev: string }) => Promise<void>,
      ) => {
        stream.emit = onEvent
        return () => {}
      },
    })

    await userEvent.type(screen.getByLabelText('Public chat revision'), '  rev-room  ')
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))

    expect(await screen.findByRole('button', { name: /Room/ })).toBeInTheDocument()
    expect(synced).toEqual(['rev-room'])
    expect(screen.getByLabelText('Public chat revision')).toHaveValue('')

    await act(async () => {
      finishFetch([])
      await fetchGate
    })
    expect(await screen.findByRole('button', { name: /Room/ })).toBeInTheDocument()

    await waitFor(() => {
      if (!stream.emit) throw new Error('stream not ready')
    })
    const emit = stream.emit
    if (!emit) throw new Error('stream not ready')
    await act(async () => {
      await emit({ rev: 'rev-room-2' })
    })
    expect(await screen.findByRole('button', { name: /again/ })).toBeInTheDocument()

    await act(async () => {
      await emit({ rev: 'rev-other' })
    })
    expect(screen.queryByRole('button', { name: /Other/ })).not.toBeInTheDocument()

    await act(async () => {
      await emit({ rev: 'rev-locked' })
    })
    expect(screen.getByRole('button', { name: /Room/ })).toBeInTheDocument()
  })

  it('rejects a private chat, a missing revision, and something that is not a chat', async () => {
    const calls: string[] = []
    renderChats({
      sync: async (rev: string) => {
        calls.push(rev)
        if (rev === 'rev-private') {
          return {
            _id: 'secret',
            channelName: 'Secret',
            messages: ['hidden'],
            _owners: [alice],
            _readers: [alice],
          }
        }
        if (rev === 'rev-locked') throw new Error('Decryption failure')
        if (rev === 'rev-token') return { n: 1 }
        throw new Error('missing')
      },
    })

    const revision = screen.getByLabelText('Public chat revision')
    const open = screen.getByRole('button', { name: 'Open' })

    await userEvent.type(revision, 'rev-private')
    await userEvent.click(open)
    expect(await screen.findByRole('alert')).toHaveTextContent('That chat is private.')
    expect(screen.queryByRole('button', { name: /Secret/ })).not.toBeInTheDocument()
    expect(calls).toEqual(['rev-private'])

    await userEvent.clear(revision)
    await userEvent.type(revision, 'rev-locked')
    await userEvent.click(open)
    await waitFor(() => expect(calls).toEqual(['rev-private', 'rev-locked']))
    expect(screen.getByRole('alert')).toHaveTextContent('That chat is private.')

    await userEvent.clear(revision)
    await userEvent.type(revision, 'rev-token')
    await userEvent.click(open)
    expect(await screen.findByRole('alert')).toHaveTextContent('That revision is not a chat.')

    await userEvent.clear(revision)
    await userEvent.type(revision, 'rev-missing')
    await userEvent.click(open)
    expect(await screen.findByRole('alert')).toHaveTextContent('No chat found for that revision.')
    expect(calls).toEqual(['rev-private', 'rev-locked', 'rev-token', 'rev-missing'])
  })
})
