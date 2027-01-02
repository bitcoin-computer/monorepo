import './App.css'
import { useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom'
import {
  Auth,
  Error404,
  UtilsContext,
  Wallet,
  SmartObject,
  Transaction,
  ComputerContext,
} from '@bitcoin-computer/components'
import Mint from './components/Mint'
import { Chats } from './components/Chats'
import { Navbar } from './components/Navbar'
import { ThemeProvider } from './components/theme-provider'

function PageFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="mx-auto w-full max-w-screen-xl px-4">{children}</div>
    </div>
  )
}

export default function App() {
  const [computer] = useState(Auth.getComputer())

  useEffect(() => {
    let close: (() => void) | undefined

    const streamToComputer = async () => {
      // Prevent double subscription in StrictMode dev
      if (close) return

      close = await computer.streamMempoolCleanup(async ({ revs }) => {
        console.log('mempool cleanup txs:', revs.join(', '))

        window.location.reload() // Reload page on mempool cleanup
      })
    }

    streamToComputer()

    return () => {
      if (close) {
        console.log('closing mempool cleanup SSE connection')
        close()
        close = undefined
      }
    }
  }, [computer])

  return (
    <BrowserRouter>
      <ThemeProvider>
        <UtilsContext.UtilsProvider>
          <ComputerContext.Provider value={computer}>
            <Auth.LoginModal />
            <Wallet />
            <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background">
              <Navbar />
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <Routes>
                  <Route path="/" element={<Chats />} />
                  <Route path="/new-chat" element={<PageFrame><Mint /></PageFrame>} />
                  <Route path="/objects/:rev" element={<PageFrame><SmartObject.Component /></PageFrame>} />
                  <Route path="/chats" element={<Chats />} />
                  <Route path="/chats/:id" element={<Chats />} />
                  <Route
                    path="/transactions/:txn"
                    element={
                      <PageFrame>
                        <Transaction.Component />
                      </PageFrame>
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace={true} />} />
                  <Route path="*" element={<Error404 />} />
                </Routes>
              </div>
            </div>
          </ComputerContext.Provider>
        </UtilsContext.UtilsProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}
