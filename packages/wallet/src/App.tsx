import './App.css'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import {
  Transaction,
  Error404,
  UtilsContext,
  ComputerContext,
  ObjectLinks,
} from '@bitcoin-computer/components'
import { useEffect, useState } from 'react'
import { Send } from './components/Send'
import { WalletGate } from './components/WalletGate'
import { Details } from './components/Details'
import Transactions from './components/Transactions'
import { SideBar } from './components/Sidebar'
import { Gate } from './components/Gate'
import { DrawerApp } from './components/DrawerApp'
import { readConfig } from './config'
import { openKeystore, type Keystore, type Session } from './keystore'
import type { WalletConfig } from './wallet-env'

export default function App({
  config: configProp,
  keystore: keystoreProp,
}: {
  config?: WalletConfig
  keystore?: Keystore
}) {
  const [loaded] = useState(() => {
    if (configProp) return { config: configProp, error: '' }
    try {
      return { config: readConfig(), error: '' }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid wallet configuration.'
      return { config: undefined, error: message }
    }
  })
  const config = loaded.config
  const [keystore] = useState(() => (config ? (keystoreProp ?? openKeystore(config)) : undefined))
  const [phase, setPhase] = useState<'loading' | 'empty' | 'locked' | 'unlocked' | 'error'>(
    'loading',
  )
  const [session, setSession] = useState<Session | null>(null)

  useEffect(() => {
    if (!keystore) return
    let live = true
    keystore.hasVault().then(
      (has) => {
        if (live) setPhase(has ? 'locked' : 'empty')
      },
      () => {
        if (live) setPhase('error')
      },
    )
    return () => {
      live = false
    }
  }, [keystore])

  function lock() {
    keystore?.lock()
    setSession(null)
    setPhase('locked')
  }

  if (!config || !keystore) {
    return (
      <p className="bg-background p-8 text-sm text-destructive" role="alert">
        {loaded.error || 'Invalid wallet configuration.'}
      </p>
    )
  }

  const drawer =
    window.location.pathname === '/drawer' || window.location.pathname.startsWith('/drawer/')

  if (phase === 'loading') {
    return (
      <div className="mx-auto min-h-screen max-w-lg bg-background p-8 text-foreground">
        <h2 className="text-center text-4xl font-bold">Bitcoin Computer Wallet</h2>
      </div>
    )
  }

  if (phase === 'error') {
    return (
      <div className="mx-auto min-h-screen max-w-lg bg-background p-8 text-foreground">
        <h2 className="mb-4 text-center text-4xl font-bold">Bitcoin Computer Wallet</h2>
        <p className="text-sm text-destructive" role="alert">
          This browser cannot store the wallet.
        </p>
      </div>
    )
  }

  if (drawer) {
    return (
      <UtilsContext.UtilsProvider>
        <DrawerApp
          config={config}
          keystore={keystore}
          locked={phase === 'locked'}
          session={phase === 'unlocked' ? session : null}
          onUnlocked={(next) => {
            setSession(next)
            setPhase('unlocked')
          }}
          onLock={lock}
        />
      </UtilsContext.UtilsProvider>
    )
  }

  if (phase !== 'unlocked' || session === null) {
    return (
      <UtilsContext.UtilsProvider>
        <Gate
          config={config}
          keystore={keystore}
          locked={phase === 'locked'}
          onUnlocked={(next) => {
            setSession(next)
            setPhase('unlocked')
          }}
        />
      </UtilsContext.UtilsProvider>
    )
  }

  const computer = session.computer

  try {
    return (
      <BrowserRouter>
        <UtilsContext.UtilsProvider>
          <ComputerContext.Provider value={computer}>
            <WalletGate computer={computer}>
              <SideBar onLock={lock} />
              <div className="bg-background p-4 text-foreground sm:ml-64">
                <div className="min-h-screen max-w-7xl p-8">
                  <Routes>
                    <Route path="/" element={<Send />} />
                    <Route path="/send" element={<Send />} />
                    <Route path="/transactions" element={<Transactions />} />
                    <Route
                      path="/transactions/:txn"
                      element={
                        <ObjectLinks.Provider value={false}>
                          <Transaction.Component />
                        </ObjectLinks.Provider>
                      }
                    />
                    <Route path="/details" element={<Details />} />
                    <Route path="*" element={<Error404 />} />
                  </Routes>
                </div>
              </div>
            </WalletGate>
          </ComputerContext.Provider>
        </UtilsContext.UtilsProvider>
      </BrowserRouter>
    )
  } catch (err) {
    if (err instanceof Error) return <Error404 message={err.message} />
    return <Error404 />
  }
}
