import { Link, NavLink } from 'react-router-dom'
import { Computer } from '@bitcoin-computer/lib'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  LayoutList,
  Lock,
  Menu,
  Monitor,
  Moon,
  RefreshCw,
  Sun,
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
import { Mark } from './Mark'
import { NetworkBadge } from './NetworkBadge'
import { useOptionalTheme } from './theme-provider'

const navRow =
  'group flex w-full items-center rounded-lg px-2 py-2 text-sm leading-5 text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]'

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
    <div className="bc-panel mb-5 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="bc-kicker">Balance</p>
        <button
          type="button"
          className="bc-icon-button"
          onClick={() => void updateBalance()}
          aria-label="Refresh balance"
        >
          <RefreshCw className="size-3.5" />
        </button>
      </div>
      <div className="mt-2 min-h-7" aria-busy={balance === null && !error}>
        {balance !== null ? (
          <p className="bc-amount-sm">
            {bigIntToStr(balance)} {computer.getChain()}
          </p>
        ) : error ? (
          <p className="bc-amount-sm">—</p>
        ) : (
          <>
            <span className="sr-only">Loading balance</span>
            <span className="bc-skeleton h-7 w-28" />
          </>
        )}
      </div>
      <div className="mt-3">
        <NetworkBadge chain={computer.getChain()} network={computer.getNetwork()} />
      </div>
      {error ? (
        <p className="bc-alert mt-3" role="alert">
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
  const Icon = theme.theme === 'dark' ? Moon : theme.theme === 'light' ? Sun : Monitor
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={navRow}>
          <Icon className="size-5 text-muted-foreground group-hover:text-foreground" />
          <span className="ms-3 flex-1 text-left whitespace-nowrap">Theme: {label}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-48">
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
  showBrand = true,
}: {
  computer: Computer
  onLock: () => void
  onNavigate?: () => void
  showBrand?: boolean
}) {
  const address = computer.getAddress()
  return (
    <>
      {showBrand ? (
        <Link
          to="/"
          onClick={onNavigate}
          className="mb-5 flex items-center gap-2 rounded-lg px-1 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"
        >
          <Mark className="size-6" />
          <span className="text-base leading-6 font-bold tracking-tight text-[var(--bc-text-heading)]">
            Bitcoin Computer
          </span>
        </Link>
      ) : null}
      <Balance computer={computer} />
      <div className="mb-5 flex items-center justify-between gap-2 px-1">
        <p className="min-w-0" title={address}>
          <span className="bc-kicker">Address</span>
          <span className="bc-mono-sm mt-1 block truncate text-muted-foreground">
            {shortenMiddle(address, 10, 6)}
          </span>
        </p>
        <CopyButton value={address} label="Copy" />
      </div>
      <ul className="space-y-1">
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
      <div className="mt-auto space-y-1 border-t border-sidebar-border pt-3">
        <button
          type="button"
          onClick={() => {
            onNavigate?.()
            onLock()
          }}
          className={navRow}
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
        className={({ isActive }) => [navRow, isActive ? 'bc-nav-active' : ''].join(' ')}
      >
        {({ isActive }) => (
          <>
            <span
              className={
                isActive
                  ? 'text-[var(--bc-status-info-text)]'
                  : 'text-muted-foreground group-hover:text-foreground'
              }
            >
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
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/95 px-3 backdrop-blur-sm md:hidden">
        <Button type="button" variant="ghost" size="icon" onClick={() => setOpen(true)}>
          <Menu />
          <span className="sr-only">Open sidebar</span>
        </Button>
        <Mark className="size-6" />
        <span className="text-base leading-6 font-bold tracking-tight text-[var(--bc-text-heading)]">
          Wallet
        </span>
        <span className="ml-auto">
          <NetworkBadge chain={computer.getChain()} network={computer.getNetwork()} />
        </span>
      </header>

      <aside
        className="fixed top-0 left-0 z-40 hidden h-screen w-64 border-r border-sidebar-border bg-sidebar md:block"
        aria-label="Sidebar"
      >
        <div className="flex h-full flex-col overflow-y-auto bg-sidebar px-3 py-5 text-sidebar-foreground">
          <SideNav computer={computer} onLock={onLock} />
        </div>
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 gap-0 p-0 md:hidden">
          <SheetHeader className="border-b border-border pr-12">
            <SheetTitle>Wallet</SheetTitle>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-4">
            <SideNav
              computer={computer}
              onLock={onLock}
              showBrand={false}
              onNavigate={() => setOpen(false)}
            />
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
