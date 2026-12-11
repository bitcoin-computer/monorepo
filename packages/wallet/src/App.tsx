import './App.css'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import {
  Auth,
  SmartObject,
  Transaction,
  Error404,
  UtilsContext,
  ComputerContext,
  ObjectLinks,
} from '@bitcoin-computer/components'
import { useEffect, useState } from 'react'
import { Assets } from './components/Assets'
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
  const [config] = useState(() => configProp ?? readConfig())
  const [keystore] = useState(() => keystoreProp ?? openKeystore(config))
  const [phase, setPhase] = useState<'loading' | 'empty' | 'locked' | 'unlocked' | 'error'>(
    'loading',
  )
  const [session, setSession] = useState<Session | null>(null)

  useEffect(() => {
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
    keystore.lock()
    setSession(null)
    setPhase('locked')
  }

  const drawer =
    window.location.pathname === '/drawer' || window.location.pathname.startsWith('/drawer/')

  if (phase === 'loading') {
    return (
      <div className="p-8 mx-auto max-w-lg dark:bg-gray-800 min-h-screen">
        <h2 className="text-4xl text-center font-bold dark:text-white">Bitcoin Computer Wallet</h2>
      </div>
    )
  }

  if (phase === 'error') {
    return (
      <div className="p-8 mx-auto max-w-lg dark:bg-gray-800 min-h-screen">
        <h2 className="text-4xl mb-4 text-center font-bold dark:text-white">
          Bitcoin Computer Wallet
        </h2>
        <p className="text-sm text-red-600" role="alert">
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
              <div className="p-4 sm:ml-64 dark:bg-gray-800">
                <div className="p-8 max-w-screen-xl min-h-screen">
                  <Routes>
                    <Route path="/" element={<Send />} />
                    <Route path="/send" element={<Send />} />
                    <Route path="/transactions" element={<Transactions />} />
                    <Route path="/assets" element={<Assets />} />
                    <Route path="/objects/:rev" element={<SmartObject.Component />} />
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
                  <Auth.LoginModal />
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
