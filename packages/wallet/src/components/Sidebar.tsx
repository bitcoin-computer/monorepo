import { Link, NavLink } from 'react-router-dom'
import { Computer } from '@bitcoin-computer/lib'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  LayoutList,
  Lock,
  Menu,
  RefreshCw,
  UserRound,
  Wallet,
} from 'lucide-react'
import { useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { ComputerContext, bigIntToStr, explainNodeError } from '@bitcoin-computer/components'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { CopyButton } from './CopyButton'
import { onBalanceRefresh, requestBalanceRefresh, shortenMiddle } from './format'
import { NetworkBadge } from './NetworkBadge'
import { useOptionalTheme } from './theme-provider'

function Balance({ computer }: { computer: Computer }) {
  const [balance, setBalance] = useState<bigint | null>(null)
  const [error, setError] = useState<string | null>(null)

  const updateBalance = useCallback(async () => {
    try {
      setBalance((await computer.getBalance()).balance)
      setError(null)
    } catch (caught) {
      setError(explainNodeError(caught) || 'Could not load the balance.')
    }
  }, [computer])

  const fund = async () => {
    try {
      await computer.faucet(1e8)
      setBalance((await computer.getBalance()).balance)
      setError(null)
      requestBalanceRefresh()
    } catch (caught) {
      setError(explainNodeError(caught) || 'Could not fund this wallet.')
    }
  }

  useEffect(() => {
    void updateBalance()
    return onBalanceRefresh(() => void updateBalance())
  }, [computer, updateBalance])

  return (
    <div className="mb-4 rounded-lg border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
          Balance
        </p>
        <button type="button" onClick={() => void updateBalance()} aria-label="Refresh balance">
          <RefreshCw className="size-4 text-muted-foreground" />
        </button>
      </div>
      <p className="mt-1 text-lg font-semibold text-foreground tabular-nums">
        {balance !== null ? `${bigIntToStr(balance)} ${computer.getChain()}` : '—'}
      </p>
      <div className="mt-2">
        <NetworkBadge chain={computer.getChain()} network={computer.getNetwork()} />
      </div>
      {error ? (
        <p className="mt-2 text-center text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      {computer.getNetwork() === 'regtest' ? (
        <Button type="button" variant="outline" size="sm" onClick={() => void fund()} className="mt-3 w-full">
          Fund
        </Button>
      ) : null}
    </div>
  )
}

function ThemeMenu() {
  const theme = useOptionalTheme()
  if (!theme) return null
  const label = theme.theme === 'system' ? 'System' : theme.theme === 'dark' ? 'Dark' : 'Light'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" className="w-full justify-start">
          Theme: {label}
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

function SideNav({
  computer,
  onLock,
  onNavigate,
}: {
  computer: Computer
  onLock: () => void
  onNavigate?: () => void
}) {
  const address = computer.getAddress()
  return (
    <>
      <Link to="/" onClick={onNavigate} className="mb-4 flex items-center gap-2 px-1">
        <img src="/logo.png" alt="" className="size-8" />
        <span className="text-sm font-semibold text-foreground">Bitcoin Computer</span>
      </Link>
      <Balance computer={computer} />
      <div className="mb-4 flex items-center justify-between gap-2 px-1">
        <p className="min-w-0 font-mono text-xs text-muted-foreground" title={address}>
          <span className="mb-1 block text-[10px] tracking-wide uppercase">Address</span>
          {shortenMiddle(address, 10, 6)}
        </p>
        <CopyButton value={address} label="Copy" />
      </div>
      <ul className="space-y-1 font-medium">
        <NavItem to="/" end icon={<Wallet className="size-5" />} label="Home" onNavigate={onNavigate} />
        <NavItem to="/send" icon={<ArrowUpRight className="size-5" />} label="Send" onNavigate={onNavigate} />
        <NavItem
          to="/receive"
          icon={<ArrowDownLeft className="size-5" />}
          label="Receive"
          onNavigate={onNavigate}
        />
        <NavItem to="/objects" icon={<Boxes className="size-5" />} label="Objects" onNavigate={onNavigate} />
        <NavItem
          to="/transactions"
          icon={<LayoutList className="size-5" />}
          label="Transactions"
          onNavigate={onNavigate}
        />
        <NavItem to="/account" icon={<UserRound className="size-5" />} label="Account" onNavigate={onNavigate} />
      </ul>
      <div className="mt-4 space-y-1 border-t border-sidebar-border pt-4">
        <button
          type="button"
          onClick={() => {
            onNavigate?.()
            onLock()
          }}
          className="group flex w-full items-center rounded-lg p-2 text-foreground hover:bg-muted"
        >
          <Lock className="size-5 text-muted-foreground group-hover:text-foreground" />
          <span className="ms-3 flex-1 text-left whitespace-nowrap">Lock</span>
        </button>
        <ThemeMenu />
      </div>
    </>
  )
}

function NavItem({
  to,
  icon,
  label,
  end,
  onNavigate,
}: {
  to: string
  icon: ReactNode
  label: string
  end?: boolean
  onNavigate?: () => void
}) {
  return (
    <li>
      <NavLink
        to={to}
        end={end}
        onClick={onNavigate}
        className={({ isActive }) =>
          [
            'group flex items-center rounded-lg p-2',
            isActive ? 'bg-primary/10 font-medium text-primary' : 'text-foreground hover:bg-muted',
          ].join(' ')
        }
      >
        {({ isActive }) => (
          <>
            <span className={isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'}>
              {icon}
            </span>
            <span className="ms-3 flex-1 whitespace-nowrap">{label}</span>
          </>
        )}
      </NavLink>
    </li>
  )
}

export function SideBar({ onLock }: { onLock: () => void }) {
  const computer = useContext(ComputerContext)
  const [open, setOpen] = useState(false)

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background px-3 md:hidden">
        <Button type="button" variant="ghost" size="icon" onClick={() => setOpen(true)}>
          <Menu />
          <span className="sr-only">Open sidebar</span>
        </Button>
        <span className="text-sm font-semibold text-foreground">Wallet</span>
        <span className="ml-auto">
          <NetworkBadge chain={computer.getChain()} network={computer.getNetwork()} />
        </span>
      </header>

      <aside
        className="fixed top-0 left-0 z-40 hidden h-screen w-64 border-r border-sidebar-border bg-sidebar md:block"
        aria-label="Sidebar"
      >
        <div className="h-full overflow-y-auto bg-sidebar px-3 py-4 text-sidebar-foreground">
          <SideNav computer={computer} onLock={onLock} />
        </div>
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 p-0 md:hidden">
          <SheetHeader>
            <SheetTitle>Wallet</SheetTitle>
          </SheetHeader>
          <div className="overflow-y-auto px-3 pb-4">
            <SideNav computer={computer} onLock={onLock} onNavigate={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
