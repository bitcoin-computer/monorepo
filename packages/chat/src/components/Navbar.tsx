import { Link, useLocation } from 'react-router-dom'
import { useWalletSession } from '@bitcoin-computer/components'
import { Menu, Monitor, Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useOptionalTheme } from './theme-provider'

function WalletConnect({ onNavigate }: { onNavigate?: () => void }) {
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

export function Logo({ name = 'Bitcoin Computer Chat' }) {
  return (
    <Link to="/" className="flex min-w-0 items-center gap-3">
      <img src="/logo.png" className="h-8 shrink-0 sm:h-10" alt="Bitcoin Computer Logo" />
      <span className="truncate text-xl font-semibold whitespace-nowrap text-foreground sm:text-2xl">
        {name}
      </span>
    </Link>
  )
}

export function Navbar() {
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  return (
    <nav className="sticky top-0 z-40 shrink-0 border-b border-border bg-background">
      <div className="mx-auto flex max-w-screen-xl flex-wrap items-center justify-between gap-3 p-4">
        <Logo />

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

        <div className="hidden items-center md:flex">
          <ul className="flex flex-row items-center gap-4">
            <WalletConnect />
            <li>
              <ThemeMenu />
            </li>
          </ul>
        </div>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="right" className="md:hidden" id="navbar-menu">
          <SheetHeader>
            <SheetTitle>Menu</SheetTitle>
          </SheetHeader>
          <ul className="flex flex-col gap-1 px-4">
            <WalletConnect onNavigate={() => setMenuOpen(false)} />
          </ul>
        </SheetContent>
      </Sheet>
    </nav>
  )
}
