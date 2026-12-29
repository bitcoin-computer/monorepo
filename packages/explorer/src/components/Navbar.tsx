import { Link, useLocation } from 'react-router-dom'
import { ComputerContext, useWalletSession } from '@bitcoin-computer/components'
import { ChevronDown, Menu, Monitor, Moon, Sun } from 'lucide-react'
import { useContext, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useOptionalTheme } from './theme-provider'
import { ExplorerSearch } from './SearchBar'
import { tryGet } from '../utils'

const DOCS_URL = 'https://docs.bitcoincomputer.io/'

const navLinkClass =
  'block whitespace-nowrap rounded-md px-2 py-1.5 text-sm font-medium text-foreground hover:bg-muted hover:text-primary md:px-0 md:py-0 md:hover:bg-transparent'

const BLOCKCHAIN_LINKS = [
  { to: '/blocks', label: 'Blocks' },
  { to: '/transactions', label: 'Transactions' },
] as const

function useUtxosPath() {
  const computer = useContext(ComputerContext)
  return tryGet(() => `/utxos/${computer.getAddress()}`, '/')
}

function blockchainActive(pathname: string) {
  return (
    pathname.startsWith('/block') ||
    pathname === '/transactions' ||
    pathname.startsWith('/transactions/') ||
    pathname.startsWith('/utxos/')
  )
}

function BlockchainMenu() {
  const { pathname } = useLocation()
  const utxosPath = useUtxosPath()
  const active = blockchainActive(pathname)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={`${navLinkClass} inline-flex items-center gap-1 ${active ? 'text-primary' : ''}`}
        >
          Blockchain
          <ChevronDown className="size-3 opacity-70" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        {BLOCKCHAIN_LINKS.map((item) => (
          <DropdownMenuItem key={item.to} asChild>
            <Link to={item.to}>{item.label}</Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem asChild>
          <Link to={utxosPath}>UTXOs</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function PrimaryNavLinks({ mobile, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  const utxosPath = useUtxosPath()

  if (mobile) {
    return (
      <>
        <li>
          <Link to="/" className={navLinkClass} onClick={onNavigate}>
            Objects
          </Link>
        </li>
        <li>
          <Link to="/modules" className={navLinkClass} onClick={onNavigate}>
            Modules
          </Link>
        </li>
        <li className="pt-1">
          <span className="block px-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            Blockchain
          </span>
        </li>
        {BLOCKCHAIN_LINKS.map((item) => (
          <li key={item.to}>
            <Link to={item.to} className={navLinkClass} onClick={onNavigate}>
              {item.label}
            </Link>
          </li>
        ))}
        <li>
          <Link to={utxosPath} className={navLinkClass} onClick={onNavigate}>
            UTXOs
          </Link>
        </li>
        <li>
          <Link to="/playground" className={navLinkClass} onClick={onNavigate}>
            Playground
          </Link>
        </li>
        <li>
          <a href={DOCS_URL} target="_blank" rel="noopener noreferrer" className={navLinkClass}>
            Docs
          </a>
        </li>
      </>
    )
  }

  return (
    <>
      <li>
        <Link to="/" className={navLinkClass}>
          Objects
        </Link>
      </li>
      <li>
        <Link to="/modules" className={navLinkClass}>
          Modules
        </Link>
      </li>
      <li>
        <BlockchainMenu />
      </li>
      <li>
        <Link to="/playground" className={navLinkClass}>
          Playground
        </Link>
      </li>
      <li>
        <a href={DOCS_URL} target="_blank" rel="noopener noreferrer" className={navLinkClass}>
          Docs
        </a>
      </li>
    </>
  )
}

function AuthNavItem({ onNavigate }: { onNavigate?: () => void }) {
  const session = useWalletSession()
  const connected = session?.connected === true
  return (
    <li>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          onNavigate?.()
          void (connected ? session?.disconnect() : session?.connect())
        }}
      >
        {connected ? 'Disconnect' : 'Connect wallet'}
      </Button>
    </li>
  )
}

function ThemeMenu() {
  const theme = useOptionalTheme()
  if (!theme) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label="Theme">
          <Sun className="size-4 dark:hidden" />
          <Moon className="hidden size-4 dark:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => theme.setTheme('light')}>
          <Sun /> Light
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => theme.setTheme('dark')}>
          <Moon /> Dark
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => theme.setTheme('system')}>
          <Monitor /> System
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function Navbar() {
  const { pathname } = useLocation()
  const isHome = pathname === '/'
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  return (
    <nav className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto max-w-screen-xl px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4">
          <Link to="/" className="flex min-w-0 shrink-0 items-center gap-2">
            <img src="/logo.png" className="h-8 shrink-0 sm:h-9" alt="Bitcoin Computer Logo" />
            <span className="hidden max-w-[11rem] truncate text-base font-semibold whitespace-nowrap text-foreground sm:inline sm:text-lg lg:max-w-none">
              Bitcoin Computer Explorer
            </span>
            <span className="text-base font-semibold text-foreground sm:hidden">BC Explorer</span>
          </Link>

          {!isHome ? (
            <div className="mx-1 hidden min-w-0 max-w-xl flex-1 md:flex lg:mx-2">
              <ExplorerSearch variant="nav" />
            </div>
          ) : (
            <div className="hidden flex-1 md:block" />
          )}

          <div className="ml-auto flex items-center gap-1 md:hidden">
            <ThemeMenu />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-expanded={menuOpen}
              aria-controls="navbar-menu"
              onClick={() => setMenuOpen(true)}
            >
              <Menu />
              <span className="sr-only">Open main menu</span>
            </Button>
          </div>

          <div className="hidden items-center md:flex md:shrink-0">
            <ul className="flex flex-row items-center gap-3 lg:gap-4">
              <PrimaryNavLinks />
              <li>
                <ThemeMenu />
              </li>
              <AuthNavItem />
            </ul>
          </div>
        </div>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="right" className="md:hidden" id="navbar-menu">
          <SheetHeader>
            <SheetTitle>Menu</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-3 px-4">
            {!isHome ? <ExplorerSearch variant="nav" /> : null}
            <ul className="flex flex-col gap-1">
              <PrimaryNavLinks mobile onNavigate={() => setMenuOpen(false)} />
              <AuthNavItem onNavigate={() => setMenuOpen(false)} />
            </ul>
          </div>
        </SheetContent>
      </Sheet>
    </nav>
  )
}
