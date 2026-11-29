import { Computer } from '@bitcoin-computer/lib'
import { FormEvent, ReactNode, useEffect, useState } from 'react'
import { openComputer, type Keystore, type Session } from '../keystore'
import { passkeySupported } from '../passkey'
import type { WalletConfig } from '../wallet-env'

const field =
  'mt-1 bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-lg block w-full p-2.5 dark:bg-gray-600 dark:border-gray-500 dark:text-white'
const button =
  'w-full text-white bg-blue-700 hover:bg-blue-800 font-medium rounded-lg text-sm px-5 py-2.5 disabled:opacity-50'

function wordsOf(phrase: string): string[] {
  return phrase.trim().split(/\s+/).filter(Boolean)
}

function Shell({ config, children }: { config: WalletConfig; children: ReactNode }) {
  return (
    <div className="p-8 mx-auto max-w-lg w-full dark:bg-gray-800 min-h-screen">
      <h2 className="text-4xl mb-2 text-center font-bold dark:text-white">Bitcoin Computer Wallet</h2>
      <p className="text-center text-sm text-gray-500 dark:text-gray-400 mb-8">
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
      className="grid grid-cols-2 gap-2 mb-4 font-mono text-sm text-gray-900 dark:text-gray-100"
    >
      {wordsOf(phrase).map((word, index) => (
        <li key={`${index}-${word}`} className="bg-gray-50 dark:bg-gray-700 rounded px-2 py-1">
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
  const [passkey, setPasskey] = useState(false)
  const [kdf, setKdf] = useState<'scrypt' | 'webauthn-prf' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    passkeySupported().then(setPasskey).catch(() => setPasskey(false))
    if (locked) keystore.kdf().then(setKdf).catch(() => setKdf(null))
  }, [keystore, locked])

  function fail(caught: unknown, fallback: string) {
    setError(caught instanceof Error ? caught.message : fallback)
  }

  function startCreate() {
    setError(null)
    setConfirmed(false)
    setPassword('')
    setConfirmPassword('')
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
    setBusy(true)
    try {
      const session = await keystore.createWithPassword(phrase, password)
      setPhrase('')
      onUnlocked(session)
    } catch (caught) {
      fail(caught, 'Could not save the wallet.')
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
    setBusy(true)
    try {
      const session = await keystore.createWithPasskey(phrase)
      setPhrase('')
      onUnlocked(session)
    } catch (caught) {
      fail(caught, 'Could not create the passkey.')
    } finally {
      setBusy(false)
    }
  }

  async function restore(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const mnemonic = typed.trim().replace(/\s+/g, ' ')
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    try {
      openComputer(mnemonic, config)
      const session = await keystore.createWithPassword(mnemonic, password)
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
    } catch {
      setError('Could not unlock the wallet.')
    } finally {
      setBusy(false)
    }
  }

  async function unlockPasskey() {
    setError(null)
    setBusy(true)
    try {
      onUnlocked(await keystore.unlockWithPasskey())
    } catch {
      setError('Could not unlock the wallet.')
    } finally {
      setBusy(false)
    }
  }

  if (locked) {
    return (
      <Shell config={config}>
        <form onSubmit={unlockPassword} className="space-y-4">
          {kdf !== 'webauthn-prf' && (
            <label className="block text-sm font-medium text-gray-900 dark:text-white">
              Password
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={field}
              />
            </label>
          )}
          {kdf === 'webauthn-prf' && !passkey && (
            <p className="text-sm text-gray-700 dark:text-gray-300">
              This wallet was saved with a passkey, which this browser does not support.
            </p>
          )}
          {error && (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          )}
          {kdf !== 'webauthn-prf' && (
            <button type="submit" className={button} disabled={busy || password.length === 0}>
              Unlock
            </button>
          )}
          {kdf === 'webauthn-prf' && passkey && (
            <button type="button" className={button} disabled={busy} onClick={unlockPasskey}>
              Unlock with a passkey
            </button>
          )}
        </form>
      </Shell>
    )
  }

  if (step === 'create') {
    return (
      <Shell config={config}>
        <p className="text-sm text-gray-700 dark:text-gray-300 mb-4">
          Write this phrase down. It is the only backup. Anyone with it can spend the funds. It is
          shown only this once.
        </p>
        <Phrase phrase={phrase} />
        <form onSubmit={savePassword} className="space-y-4">
          <label className="flex gap-2 items-start text-sm text-gray-900 dark:text-gray-200">
            <input
              type="checkbox"
              className="mt-1"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            I have written down this phrase. It will not be shown again.
          </label>
          <label className="block text-sm font-medium text-gray-900 dark:text-white">
            Password
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={field}
            />
          </label>
          <label className="block text-sm font-medium text-gray-900 dark:text-white">
            Confirm password
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className={field}
            />
          </label>
          {error && (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            className={button}
            disabled={!confirmed || busy || password.length === 0 || confirmPassword.length === 0}
          >
            Save wallet
          </button>
          {passkey && (
            <button
              type="button"
              className={button}
              disabled={!confirmed || busy}
              onClick={savePasskey}
            >
              Save with a passkey
            </button>
          )}
        </form>
      </Shell>
    )
  }

  if (step === 'restore') {
    return (
      <Shell config={config}>
        <form onSubmit={restore} className="space-y-4">
          <label className="block text-sm font-medium text-gray-900 dark:text-white">
            Recovery phrase
            <textarea
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              className={field}
              rows={3}
            />
          </label>
          <label className="block text-sm font-medium text-gray-900 dark:text-white">
            Password
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={field}
            />
          </label>
          <label className="block text-sm font-medium text-gray-900 dark:text-white">
            Confirm password
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className={field}
            />
          </label>
          {error && (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className={button} disabled={busy || password.length === 0}>
            Restore wallet
          </button>
        </form>
      </Shell>
    )
  }

  return (
    <Shell config={config}>
      <div className="space-y-3">
        <button type="button" className={button} onClick={startCreate}>
          Create a wallet
        </button>
        <button type="button" className={button} onClick={() => setStep('restore')}>
          Restore a wallet
        </button>
      </div>
    </Shell>
  )
}
