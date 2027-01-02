import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ComputerContext, Modal, UtilsContext } from '@bitcoin-computer/components'
import type { Computer } from '@bitcoin-computer/lib'
import { MemoryRouter } from 'react-router-dom'

import { createChatExpression } from '../contracts/chat'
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
    const open = screen.getByRole('button', { name: /Open/ })
    expect(within(secret).getByText('Private')).toBeInTheDocument()
    expect(within(open).queryByText('Private')).not.toBeInTheDocument()
  })

  it('defaults the create dialog to private and can create a public chat', async () => {
    const encoded: string[] = []
    renderChats({
      encode: async ({ exp }: { exp: string }) => {
        encoded.push(exp)
        return {
          tx: { id: 'tx' },
          effect: { res: { _id: 'created', channelName: 'Room', messages: [], _owners: [alice] } },
        } as never
      },
      broadcast: async () => {},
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
      expect(encoded).toEqual([createChatExpression('Room', alice, true)])
    })

    await userEvent.click(screen.getByRole('button', { name: 'Create new chat' }))
    await userEvent.type(screen.getByLabelText('Channel Name'), 'say "hi"')
    await userEvent.click(await screen.findByRole('radio', { name: 'Public' }))
    await userEvent.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => {
      expect(encoded).toEqual([
        createChatExpression('Room', alice, true),
        createChatExpression('say "hi"', alice, false),
      ])
    })
  })
})
