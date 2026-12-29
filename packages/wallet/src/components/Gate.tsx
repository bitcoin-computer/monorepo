import { Computer } from '@bitcoin-computer/lib'
import { FormEvent, ReactNode, useEffect, useState } from 'react'
import { UnlockError, openComputer, type Keystore, type Session } from '../keystore'
import { passkeySupported } from '../passkey'
import type { WalletConfig } from '../wallet-env'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const area =
  'mt-1 block w-full rounded-lg border border-input bg-muted p-2.5 text-sm text-foreground'

function wordsOf(phrase: string): string[] {
  return phrase.trim().split(/\s+/).filter(Boolean)
}

function Shell({ config, children }: { config: WalletConfig; children: ReactNode }) {
  return (
    <div className="mx-auto min-h-screen w-full max-w-lg bg-background p-8 text-foreground">
      <h2 className="mb-2 text-center text-4xl font-bold">Bitcoin Computer Wallet</h2>
      <p className="mb-8 text-center text-sm text-muted-foreground">
        {config.chain} {config.network}
      </p>
      {children}
    </div>
  )
}

function Phrase({ phrase }: { phrase: string }) {
  return (
    <ol
      data-testid="recovery-phrase"
      className="mb-4 grid grid-cols-2 gap-2 font-mono text-sm text-foreground"
    >
      {wordsOf(phrase).map((word, index) => (
        <li key={`${index}-${word}`} className="rounded bg-muted px-2 py-1">
          {index + 1}. {word}
        </li>
      ))}
    </ol>
  )
}

export function Gate({
  config,
  keystore,
  locked,
  onUnlocked,
}: {
  config: WalletConfig
  keystore: Keystore
  locked: boolean
  onUnlocked: (session: Session) => void
}) {
  const [step, setStep] = useState<'choose' | 'create' | 'restore'>('choose')
  const [phrase, setPhrase] = useState('')
  const [typed, setTyped] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passkeyAvailable, setPasskeyAvailable] = useState(false)
  const [hasPasskey, setHasPasskey] = useState(false)
  const [removed, setRemoved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    passkeySupported()
      .then(setPasskeyAvailable)
      .catch(() => setPasskeyAvailable(false))
    if (locked) {
      keystore
        .read()
        .then((record) => setHasPasskey(Boolean(record?.credentialId)))
        .catch(() => setHasPasskey(false))
    }
  }, [keystore, locked])

  function fail(caught: unknown, fallback: string) {
    setError(caught instanceof Error ? caught.message : fallback)
  }

  function hidePhraseIfUnsaved(caught: unknown, fallback: string) {
    const message = caught instanceof Error ? caught.message : fallback
    setError(message)
    if (message.includes('A wallet already exists')) {
      setPhrase('')
      setStep('choose')
    }
  }

  async function startCreate() {
    setError(null)
    setConfirmed(false)
    setPassword('')
    setConfirmPassword('')
    if (await keystore.hasVault()) {
      setPhrase('')
      setError('A wallet already exists on this origin')
      return
    }
    setPhrase(
      new Computer({
        chain: config.chain,
        network: config.network,
        url: config.nodeUrl,
        mode: config.network === 'mainnet' ? 'prod' : 'dev',
      }).getMnemonic(),
    )
    setStep('create')
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!confirmed) {
      setError('Write down the phrase and confirm it.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    if (password.length < 8) {
      setError('Use at least 8 characters.')
      return
    }
    setBusy(true)
    try {
      const session = await keystore.createWithPassword(phrase, password)
      setPhrase('')
      onUnlocked(session)
    } catch (caught) {
      hidePhraseIfUnsaved(caught, 'Could not save the wallet.')
    } finally {
      setBusy(false)
    }
  }

  async function savePasskey() {
    setError(null)
    if (!confirmed) {
      setError('Write down the phrase and confirm it.')
      return
    }
    if (!password || password !== confirmPassword) {
      setError(password ? 'Passwords do not match.' : 'Enter a password.')
      return
    }
    if (password.length < 8) {
      setError('Use at least 8 characters.')
      return
    }
    setBusy(true)
    try {
      const session = await keystore.createWithPasskey(phrase, password)
      setPhrase('')
      onUnlocked(session)
    } catch (caught) {
      hidePhraseIfUnsaved(caught, 'Could not create the passkey.')
    } finally {
      setBusy(false)
    }
  }

  async function restore(event: FormEvent | null, passkey = false) {
    event?.preventDefault()
    setError(null)
    const mnemonic = typed.trim().replace(/\s+/g, ' ')
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    if (password.length < 8) {
      setError('Use at least 8 characters.')
      return
    }
    setBusy(true)
    try {
      openComputer(mnemonic, config)
      const session = passkey
        ? await keystore.createWithPasskey(mnemonic, password)
        : await keystore.createWithPassword(mnemonic, password)
      setTyped('')
      onUnlocked(session)
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : ''
      setError(
        message === 'Invalid mnemonic'
          ? 'That phrase is not a valid BIP39 recovery phrase.'
          : message || 'Could not restore the wallet.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function unlockPassword(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      onUnlocked(await keystore.unlockWithPassword(password))
    } catch (caught) {
      setError(
        caught instanceof UnlockError || !(caught instanceof Error)
          ? 'Could not unlock the wallet.'
          : caught.message,
      )
    } finally {
      setBusy(false)
    }
  }

  async function unlockPasskey() {
    setError(null)
    setBusy(true)
    try {
      onUnlocked(await keystore.unlockWithPasskey())
    } catch (caught) {
      setError(
        caught instanceof UnlockError || !(caught instanceof Error)
          ? 'Could not unlock the wallet.'
          : caught.message,
      )
    } finally {
      setBusy(false)
    }
  }

  async function forgetWallet() {
    const ok = window.confirm(
      'Forget this wallet on this device? The recovery phrase is needed to restore it.',
    )
    if (!ok) return
    setError(null)
    setBusy(true)
    try {
      await keystore.forget()
      setPassword('')
      setRemoved(true)
    } catch (caught) {
      fail(caught, 'Could not forget the wallet.')
    } finally {
      setBusy(false)
    }
  }

  if (locked && !removed) {
    return (
      <Shell config={config}>
        <form onSubmit={unlockPassword} className="space-y-4">
          <label className="block text-sm font-medium text-foreground">
            Password
            <Input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1"
            />
          </label>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <Button className="w-full" type="submit" disabled={busy || password.length === 0}>
            Unlock
          </Button>
          {hasPasskey && passkeyAvailable && (
            <Button className="w-full" type="button" disabled={busy} onClick={unlockPasskey}>
              Unlock with a passkey
            </Button>
          )}
          <Button className="w-full" type="button" disabled={busy} onClick={forgetWallet}>
            Forget this wallet on this device
          </Button>
        </form>
      </Shell>
    )
  }

  if (step === 'create') {
    return (
      <Shell config={config}>
        <p className="mb-4 text-sm text-muted-foreground">
          Write this phrase down. It is the only backup. Anyone with it can spend the funds. It is
          shown only this once.
        </p>
        <Phrase phrase={phrase} />
        <form onSubmit={savePassword} className="space-y-4">
          <label className="flex items-start gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="mt-1"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            I have written down this phrase. It will not be shown again.
          </label>
          <label className="block text-sm font-medium text-foreground">
            Password
            <Input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1"
            />
          </label>
          <label className="block text-sm font-medium text-foreground">
            Confirm password
            <Input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="mt-1"
            />
          </label>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <Button className="w-full"
            type="submit"
           
            disabled={!confirmed || busy || password.length === 0 || confirmPassword.length === 0}
          >
            Save wallet
          </Button>
          {passkeyAvailable && (
            <Button className="w-full"
              type="button"
             
              disabled={!confirmed || busy || password.length === 0 || confirmPassword.length === 0}
              onClick={savePasskey}
            >
              Save with a passkey
            </Button>
          )}
        </form>
      </Shell>
    )
  }

  if (step === 'restore') {
    return (
      <Shell config={config}>
        <form onSubmit={(event) => restore(event)} className="space-y-4">
          <label className="block text-sm font-medium text-foreground">
            Recovery phrase
            <textarea
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              className={area}
              rows={3}
            />
          </label>
          <label className="block text-sm font-medium text-foreground">
            Password
            <Input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1"
            />
          </label>
          <label className="block text-sm font-medium text-foreground">
            Confirm password
            <Input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="mt-1"
            />
          </label>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <Button className="w-full" type="submit" disabled={busy || password.length === 0}>
            Restore wallet
          </Button>
          {passkeyAvailable && (
            <Button className="w-full"
              type="button"
             
              disabled={busy || password.length === 0}
              onClick={() => restore(null, true)}
            >
              Save with a passkey
            </Button>
          )}
        </form>
      </Shell>
    )
  }

  return (
    <Shell config={config}>
      <div className="space-y-3">
        <Button className="w-full" type="button" onClick={startCreate}>
          Create a wallet
        </Button>
        <Button className="w-full" type="button" onClick={() => setStep('restore')}>
          Restore a wallet
        </Button>
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
    </Shell>
  )
}
