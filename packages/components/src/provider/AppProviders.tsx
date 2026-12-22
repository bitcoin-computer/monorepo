import { useMemo, type ReactNode } from 'react'
import { ComputerContext } from '../ComputerContext'
import { readAppConfig, type AppConfig } from './app-config'
import { computerForSession } from './computer'
import { useWalletSession, WalletSessionProvider } from './WalletSession'

function ComputerFromSession({
  config,
  children,
}: {
  config: AppConfig
  children: ReactNode
}) {
  const session = useWalletSession()
  const computer = useMemo(
    () => computerForSession(config, session),
    [config, session],
  )
  return <ComputerContext.Provider value={computer}>{children}</ComputerContext.Provider>
}

/** Wallet drawer plus a watch-only computer. The app does not keep a seed. */
export function AppProviders({ children }: { children: ReactNode }) {
  const loaded = useMemo(() => {
    try {
      return { config: readAppConfig() }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid configuration.'
      return { message }
    }
  }, [])
  if (!loaded.config) return <p role="alert">{loaded.message}</p>
  const config = loaded.config
  return (
    <WalletSessionProvider config={config}>
      <ComputerFromSession config={config}>{children}</ComputerFromSession>
    </WalletSessionProvider>
  )
}
