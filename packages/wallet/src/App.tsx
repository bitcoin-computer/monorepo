import './App.css'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import {
  Transaction,
  Error404,
  UtilsContext,
  ComputerContext,
  ObjectLinks,
} from '@bitcoin-computer/components'
import { useEffect, useState, type ReactNode } from 'react'
import { Send } from './components/Send'
import { Home } from './components/Home'
import { Receive } from './components/Receive'
import { Objects } from './components/Objects'
import { WalletGate } from './components/WalletGate'
import { Details } from './components/Details'
import Transactions from './components/Transactions'
import { SideBar } from './components/Sidebar'
import { Mark } from './components/Mark'
import { Gate } from './components/Gate'
import { DrawerApp } from './components/DrawerApp'
import { readConfig } from './config'
import { openKeystore, type Keystore, type Session } from './keystore'
import type { WalletConfig } from './wallet-env'

function Boot({ children }: { children: ReactNode }) {
  return (
    <div className="bc-canvas flex min-h-screen items-center justify-center px-6 py-16 text-foreground">
      <div className="w-full max-w-md text-center">
        <Mark className="mx-auto mb-5 size-10" />
        {children}
      </div>
    </div>
  )
}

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
      <Boot>
        <p className="bc-alert text-left" role="alert">
          {loaded.error || 'Invalid wallet configuration.'}
        </p>
      </Boot>
    )
  }

  const drawer =
    window.location.pathname === '/drawer' || window.location.pathname.startsWith('/drawer/')

  if (phase === 'loading') {
    return (
      <Boot>
        <h1 className="text-[32px] leading-10 font-bold tracking-[-0.01em]">Bitcoin Computer Wallet</h1>
        <div className="bc-skeleton mx-auto mt-6 h-2 w-24" aria-hidden="true" />
      </Boot>
    )
  }

  if (phase === 'error') {
    return (
      <Boot>
        <h1 className="text-[32px] leading-10 font-bold tracking-[-0.01em]">Bitcoin Computer Wallet</h1>
        <p className="bc-alert mt-6 text-left" role="alert">
          This browser cannot store the wallet.
        </p>
      </Boot>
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
              <div className="min-h-screen bg-background text-foreground">
                <SideBar onLock={lock} />
                <div className="bc-canvas min-h-screen md:pl-64">
                  <main className="w-full max-w-3xl px-4 py-6 md:px-8 md:py-10">
                  <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/send" element={<Send />} />
                    <Route path="/receive" element={<Receive />} />
                    <Route path="/objects" element={<Objects />} />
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
                    <Route path="/account" element={<Details />} />
                    <Route path="*" element={<Error404 />} />
                  </Routes>
                  </main>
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
