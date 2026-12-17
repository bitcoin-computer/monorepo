import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ResidencyGate, envFlag } from '@bitcoin-computer/components/compliance'
import App from './App'
import './index.css'

const root = document.getElementById('root')
const appConfig = (window as unknown as { __BC_APP_CONFIG__?: unknown }).__BC_APP_CONFIG__
if (import.meta.env.PROD && !appConfig) {
  if (root) {
    root.innerHTML =
      '<p role="alert">Missing /config.js. This build has no wallet or node origin.</p>'
  }
  throw new Error('Missing /config.js. This build has no wallet or node origin.')
}

createRoot(root!).render(
  <StrictMode>
    <ResidencyGate attestation={envFlag(import.meta.env.VITE_ATTESTATION, import.meta.env.PROD)}>
      <App />
    </ResidencyGate>
  </StrictMode>,
)
