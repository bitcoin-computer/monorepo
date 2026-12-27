import './App.css'
import { useState } from 'react'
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
import { Navbar } from './components/Navbar'
import Mint from './components/Mint'
import { AllAssets, MyAssets } from './components/Assets'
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
            <div className="mx-auto w-full max-w-screen-xl px-4 py-6 sm:px-6 sm:py-8">
              <Routes>
                <Route path="/" element={<AllAssets />} />
                <Route path="/mine" element={<MyAssets />} />
                <Route path="/mint" element={<Mint />} />
                <Route path="/objects/:rev" element={<SmartObject.Component compact />} />
                <Route path="/transactions/:txn" element={<Transaction.Component />} />
                <Route path="*" element={<Navigate to="/" replace={true} />} />
                <Route path="*" element={<Error404 />} />
              </Routes>
            </div>
          </ComputerContext.Provider>
        </UtilsContext.UtilsProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}
