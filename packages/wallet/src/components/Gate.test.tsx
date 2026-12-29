import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Gate } from './Gate'
import { memoryStore, openKeystore } from '../keystore'
import type { WalletConfig } from '../wallet-env'

const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const REGTEST_ADDRESS = 'mmeJodQkoN5u1W2XGYkbY9bjGeEn3q5pvD'

const config: WalletConfig = {
  chain: 'LTC',
  network: 'regtest',
  nodeUrl: 'http://127.0.0.1:1031',
  walletOrigin: 'http://localhost:1033',
  frameAncestors: 'http://localhost:1032',
  connectSrc: '',
  dev: true,
}

async function phraseOnScreen(): Promise<string> {
  const items = await screen.findAllByRole('listitem')
  return items.map((item) => item.textContent?.replace(/^\d+\.\s*/, '') ?? '').join(' ')
}

describe('Gate', () => {
  it('shows the phrase once and requires confirmation before hiding it', async () => {
    const keystore = openKeystore(config, memoryStore())
    const onUnlocked = vi.fn()
    render(<Gate config={config} keystore={keystore} locked={false} onUnlocked={onUnlocked} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create a wallet' }))
    const phrase = await phraseOnScreen()
    expect(phrase.split(' ')).toHaveLength(12)
    expect(screen.getByRole('button', { name: 'Save wallet' })).toBeDisabled()
    expect(screen.getByLabelText(/^Password$/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('checkbox', { name: /written down/i }))
    fireEvent.change(screen.getByLabelText(/^Password$/), { target: { value: 'secret-password' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'secret-password' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save wallet' }))

    await waitFor(() => expect(onUnlocked).toHaveBeenCalled(), { timeout: 15000 })
    expect(screen.getByTestId('recovery-phrase').textContent?.trim()).toBe('')
    expect(document.body.textContent?.includes(phrase)).toBe(false)
    expect(JSON.stringify(await keystore.read()).includes(phrase)).toBe(false)
    expect(localStorage.getItem('BIP_39_KEY')).toBeNull()
  })

  it('restores a BIP39 phrase the user types', async () => {
    const keystore = openKeystore(config, memoryStore())
    const onUnlocked = vi.fn()
    render(<Gate config={config} keystore={keystore} locked={false} onUnlocked={onUnlocked} />)
    fireEvent.click(screen.getByRole('button', { name: 'Restore a wallet' }))
    fireEvent.change(screen.getByLabelText('Recovery phrase'), { target: { value: PHRASE } })
    fireEvent.change(screen.getByLabelText(/^Password$/), { target: { value: 'secret-password' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'secret-password' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Restore wallet' }))
    await waitFor(() => expect(onUnlocked).toHaveBeenCalled(), { timeout: 15000 })
    expect(onUnlocked.mock.calls[0][0].address).toBe(REGTEST_ADDRESS)
    expect(JSON.stringify(await keystore.read()).includes(PHRASE)).toBe(false)
  })

  it('does not reveal the seed when unlock fails', async () => {
    const store = memoryStore()
    const keystore = openKeystore(config, store)
    await keystore.createWithPassword(PHRASE, 'right-password')
    keystore.lock()
    const onUnlocked = vi.fn()
    render(<Gate config={config} keystore={keystore} locked onUnlocked={onUnlocked} />)
    fireEvent.change(screen.getByLabelText(/^Password$/), { target: { value: 'wrong-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not unlock the wallet.')
    expect(onUnlocked).not.toHaveBeenCalled()
    expect(keystore.current()).toBeNull()
    expect(document.body.textContent?.includes(PHRASE)).toBe(false)
  })

  it('does not offer create, restore, or a recovery phrase when embedded', async () => {
    cleanup()
    const store = memoryStore()
    const keystore = openKeystore(config, store)
    await keystore.createWithPassword(PHRASE, 'right-password')
    keystore.lock()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const view = render(
      <Gate config={config} keystore={keystore} locked embedded onUnlocked={vi.fn()} />,
    )
    expect(screen.getByLabelText(/^Password$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Create a wallet' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Recovery phrase')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Forget this wallet on this device' }))
    const link = await screen.findByRole('link', { name: 'Open the wallet' })
    expect(link).toHaveAttribute('href', config.walletOrigin)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.queryByRole('button', { name: 'Create a wallet' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restore a wallet' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Recovery phrase')).not.toBeInTheDocument()
    expect(screen.queryByTestId('recovery-phrase')).not.toBeInTheDocument()
    expect(await keystore.read()).toBeUndefined()
    confirm.mockRestore()
    view.unmount()

    render(
      <Gate
        config={config}
        keystore={openKeystore(config, memoryStore())}
        locked={false}
        embedded
        onUnlocked={vi.fn()}
      />,
    )
    expect(screen.getByRole('link', { name: 'Open the wallet' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Create a wallet' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restore a wallet' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Recovery phrase')).not.toBeInTheDocument()
    expect(document.querySelector('textarea')).toBeNull()
    cleanup()
  })

  it('forgets the wallet on this device and shows create', async () => {
    const store = memoryStore()
    const keystore = openKeystore(config, store)
    await keystore.createWithPassword(PHRASE, 'right-password')
    keystore.lock()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<Gate config={config} keystore={keystore} locked onUnlocked={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Forget this wallet on this device' }))
    expect(confirm).toHaveBeenCalledWith(
      'Forget this wallet on this device? The recovery phrase is needed to restore it.',
    )
    expect(await screen.findByRole('button', { name: 'Create a wallet' })).toBeInTheDocument()
    expect(await keystore.read()).toBeUndefined()
    confirm.mockRestore()
  })

  it('offers a passkey and a password when the browser supports PRF', async () => {
    vi.stubGlobal('PublicKeyCredential', {
      getClientCapabilities: async () => ({ 'extension:prf': true }),
    })
    render(
      <Gate
        config={config}
        keystore={openKeystore(config, memoryStore())}
        locked={false}
        onUnlocked={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Create a wallet' }))
    expect(await screen.findByRole('button', { name: 'Save with a passkey' })).toBeInTheDocument()
    expect(screen.getByLabelText(/^Password$/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save wallet' })).toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('turns spellcheck off on the recovery phrase and offers a passkey on restore', async () => {
    vi.stubGlobal('PublicKeyCredential', {
      getClientCapabilities: async () => ({ 'extension:prf': true }),
    })
    render(
      <Gate
        config={config}
        keystore={openKeystore(config, memoryStore())}
        locked={false}
        onUnlocked={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Restore a wallet' }))
    const phrase = screen.getByLabelText('Recovery phrase')
    expect(phrase).toHaveAttribute('spellcheck', 'false')
    expect(phrase).toHaveAttribute('autocapitalize', 'off')
    expect(phrase).toHaveAttribute('autocorrect', 'off')
    expect(await screen.findByRole('button', { name: 'Save with a passkey' })).toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('does not show a phrase when a wallet already exists', async () => {
    const store = memoryStore()
    const keystore = openKeystore(config, store)
    await keystore.createWithPassword(PHRASE, 'right-password')
    render(<Gate config={config} keystore={keystore} locked={false} onUnlocked={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create a wallet' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('A wallet already exists')
    expect(screen.queryByTestId('recovery-phrase')).not.toBeInTheDocument()
  })

  it('hides the phrase when another tab saved the wallet first', async () => {
    const store = memoryStore()
    const keystore = openKeystore(config, store)
    render(<Gate config={config} keystore={keystore} locked={false} onUnlocked={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create a wallet' }))
    const phrase = await phraseOnScreen()
    await openKeystore(config, store).createWithPassword(PHRASE, 'other-password')
    fireEvent.click(screen.getByRole('checkbox', { name: /written down/i }))
    fireEvent.change(screen.getByLabelText(/^Password$/), { target: { value: 'secret-password' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'secret-password' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save wallet' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('A wallet already exists')
    expect(document.body.textContent?.includes(phrase)).toBe(false)
  })
})
