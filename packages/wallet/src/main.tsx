import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ResidencyGate, envFlag } from '@bitcoin-computer/components/compliance'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ResidencyGate attestation={envFlag(import.meta.env.VITE_ATTESTATION, import.meta.env.PROD)}>
      <App />
    </ResidencyGate>
  </StrictMode>,
)
