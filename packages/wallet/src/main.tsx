import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ResidencyGate, envFlag } from '@bitcoin-computer/components/compliance'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ResidencyGate
      geoblock={envFlag(import.meta.env.VITE_GEOBLOCK, import.meta.env.PROD)}
      attestation={envFlag(import.meta.env.VITE_ATTESTATION, import.meta.env.PROD)}
    >
      <App />
    </ResidencyGate>
  </StrictMode>,
)
