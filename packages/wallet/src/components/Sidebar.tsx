import { Link } from 'react-router-dom'
import { Computer } from '@bitcoin-computer/lib'
import { ArrowUpRight, LayoutList, Menu, RefreshCw, UserRound, Lock } from 'lucide-react'
import { useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { ComputerContext, bigIntToStr, explainNodeError } from '@bitcoin-computer/components'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useOptionalTheme } from './theme-provider'

function Balance({ computer }: { computer: Computer }) {
  const [balance, setBalance] = useState<bigint | null>(null)
  const [error, setError] = useState<string | null>(null)

  const updateBalance = useCallback(async () => {
    try {
      setBalance((await computer.getBalance()).balance)
      setError(null)
    } catch (error) {
      setError(explainNodeError(error) || 'Could not load the balance.')
    }
  }, [computer])

  const fund = async () => {
    try {
      await computer.faucet(1e8)
      setBalance((await computer.getBalance()).balance)
      setError(null)
    } catch (error) {
      setError(explainNodeError(error) || 'Could not fund this wallet.')
    }
  }

  useEffect(() => {
    updateBalance()
  }, [computer, updateBalance])

  return (
    <Card className="relative my-4 bg-[var(--bc-status-info-bg)] text-[var(--bc-status-info-text)] ring-0">
      <CardContent className="px-4 py-6 text-center">
        <div className="mb-1 text-2xl font-bold" id="dropdown-cta">
          {balance !== null && (
            <>
              {bigIntToStr(balance)} {computer.getChain()}{' '}
            </>
          )}
          <button type="button" onClick={updateBalance} className="inline align-middle" aria-label="Refresh balance">
            <RefreshCw className="mb-1 ml-1 inline size-4" />
          </button>
        </div>
        {error && (
          <p className="text-center text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <Badge variant="secondary" className="mt-1 uppercase">
          {computer.getNetwork()}
        </Badge>
        {computer.getNetwork() === 'regtest' && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fund}
            className="absolute right-2 bottom-2 h-7 px-2 text-xs"
          >
            Fund
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

function ThemeMenu() {
  const theme = useOptionalTheme()
  if (!theme) return null
  const label = theme.theme === 'system' ? 'Theme' : theme.theme === 'dark' ? 'Dark' : 'Light'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" className="w-full justify-start">
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuItem onSelect={() => theme.setTheme('light')}>Light</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => theme.setTheme('dark')}>Dark</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => theme.setTheme('system')}>System</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function SideNav({ computer, onLock }: { computer: Computer; onLock: () => void }) {
  return (
    <>
      <Balance computer={computer} />
      <p className="mb-4 break-all px-2 font-mono text-xs text-muted-foreground">
        <span className="mb-1 block text-[10px] tracking-wide uppercase">Address</span>
        {computer.getAddress()}
      </p>
      <ul className="space-y-2 font-medium">
        <NavItem to="/send" icon={<ArrowUpRight className="size-5" />} label="Send" />
        <NavItem to="/transactions" icon={<LayoutList className="size-5" />} label="Transactions" />
        <NavItem to="/details" icon={<UserRound className="size-5" />} label="Details" />
        <li>
          <button
            type="button"
            onClick={onLock}
            className="group flex w-full items-center rounded-lg p-2 text-foreground hover:bg-muted"
          >
            <Lock className="size-5 text-muted-foreground group-hover:text-foreground" />
            <span className="ms-3 flex-1 text-left whitespace-nowrap">Lock</span>
          </button>
        </li>
      </ul>
      <div className="mt-4">
        <ThemeMenu />
      </div>
    </>
  )
}

function NavItem({ to, icon, label }: { to: string; icon: ReactNode; label: string }) {
  return (
    <li>
      <Link
        to={to}
        className="group flex items-center rounded-lg p-2 text-foreground hover:bg-muted"
      >
        <span className="text-muted-foreground group-hover:text-foreground">{icon}</span>
        <span className="ms-3 flex-1 whitespace-nowrap">{label}</span>
      </Link>
    </li>
  )
}

export function SideBar({ onLock }: { onLock: () => void }) {
  const computer = useContext(ComputerContext)
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="mt-2 ml-3 sm:hidden"
        onClick={() => setOpen(true)}
      >
        <Menu />
        <span className="sr-only">Open sidebar</span>
      </Button>

      <aside
        className="fixed top-0 left-0 z-40 hidden h-screen w-64 border-r border-sidebar-border bg-sidebar sm:block"
        aria-label="Sidebar"
      >
        <div className="h-full overflow-y-auto bg-sidebar px-3 py-4 text-sidebar-foreground">
          <SideNav computer={computer} onLock={onLock} />
        </div>
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-64 p-0 sm:hidden">
          <SheetHeader>
            <SheetTitle>Wallet</SheetTitle>
          </SheetHeader>
          <div className="overflow-y-auto px-3 pb-4">
            <SideNav computer={computer} onLock={onLock} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
