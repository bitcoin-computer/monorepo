import './App.css'
import { useState } from 'react'
import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom'
import { Auth, UtilsContext, Wallet, ComputerContext } from '@bitcoin-computer/components'
import { ChessBoard } from './components/ChessBoard'
import { Navbar } from './components/Navbar'
import { Home } from './components/Home'
import { TokenBalance } from './components/TokenBalance'
import { ThemeProvider } from './components/theme-provider'

export default function App() {
  const [computer] = useState(Auth.getComputer())

  return (
    <BrowserRouter>
      <ThemeProvider>
        <UtilsContext.UtilsProvider>
          <ComputerContext.Provider value={computer}>
            <Auth.LoginModal />
            <Wallet />
            <Navbar />
            <div className="min-h-screen w-full bg-background px-4 text-foreground lg:px-24">
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/game/:id" element={<ChessBoard />} />
                <Route path="/tokens" element={<TokenBalance />} />
                <Route path="*" element={<Navigate to="/" replace={true} />} />
              </Routes>
            </div>
          </ComputerContext.Provider>
        </UtilsContext.UtilsProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}
