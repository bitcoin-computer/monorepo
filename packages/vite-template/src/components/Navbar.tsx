import { Link, useLocation } from 'react-router-dom'
import { Modal, Auth, UtilsContext, Drawer } from '@bitcoin-computer/components'
import { ChevronDown, Menu, Monitor, Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Chain, Network } from '../types/common'
import { useOptionalTheme } from './theme-provider'

const modalTitle = 'Connect to Node'
const modalId = 'unsupported-config-modal'

const navLinkClass =
  'block whitespace-nowrap rounded-md px-2 py-1.5 text-sm font-medium text-foreground hover:bg-muted hover:text-primary md:px-0 md:py-0 md:hover:bg-transparent'

const chainOptions: { chain: Chain; network: Network }[] = [
  { chain: 'LTC', network: 'mainnet' },
  { chain: 'LTC', network: 'testnet' },
  { chain: 'LTC', network: 'regtest' },
  { chain: 'BTC', network: 'mainnet' },
  { chain: 'BTC', network: 'testnet' },
  { chain: 'BTC', network: 'regtest' },
]

function formatChainAndNetwork(chain: Chain, network: Network) {
  const map = {
    mainnet: '',
    testnet: 't',
    regtest: 'r',
  }
  const prefix = map[network]
  return `${prefix}${chain}`
}

function ModalContent() {
  const [url, setUrl] = useState<string>('')
  function setNetwork(e: React.SyntheticEvent) {
    e.preventDefault()
    localStorage.setItem('URL', url)
  }

  function closeModal() {
    Modal.get(modalId).hide()
  }

  return (
    <form onSubmit={setNetwork}>
      <div className="grid gap-2 p-4 md:p-5">
        <Label htmlFor="url">Please insert the URL of a node for your desired configuration</Label>
        <Input
          onChange={(e) => setUrl(e.target.value)}
          value={url}
          type="text"
          name="url"
          id="url"
          placeholder="http://127.0.0.1:1031"
          required
        />
        <p className="mt-2 text-sm text-foreground">
          Want to run your own node? Click{' '}
          <Link
            to="https://github.com/bitcoin-computer/monorepo/tree/main/packages/node#readme"
            target="_blank"
            className="font-medium text-primary hover:underline"
          >
            here
          </Link>
        </p>
      </div>

      <div className="flex items-center gap-3 border-t border-border p-4 md:p-5">
        <Button type="submit">Connect</Button>
        <Button type="button" variant="outline" onClick={closeModal}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

function SignInItem({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <li>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          onNavigate?.()
          // The shared sign-in dialog stays mounted, so Radix treats the trusted
          // click that opens it as an outside press and closes it on the same turn.
          window.setTimeout(() => Modal.showModal('sign-in-modal'), 0)
        }}
      >
        Sign in
      </Button>
    </li>
  )
}

function WalletItem({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <li className={navLinkClass} onClickCapture={onNavigate}>
      <Drawer.ShowDrawer text="Wallet" id="wallet-drawer" />
    </li>
  )
}

function ChainMenu() {
  const [dropDownLabel, setDropDownLabel] = useState<string>('LTC')
  const { toast } = UtilsContext.useUtilsComponents()

  useEffect(() => {
    const { chain, network } = Auth.defaultConfiguration()
    setDropDownLabel(formatChainAndNetwork(chain ?? 'LTC', network ?? 'regtest'))
  }, [])

  const setChainAndNetwork = (chain: Chain, network: Network) => {
    try {
      localStorage.setItem('CHAIN', chain)
      localStorage.setItem('NETWORK', network)
      setDropDownLabel(formatChainAndNetwork(chain, network))
      window.location.href = '/'
    } catch {
      toast.error('Error setting chain and network')
      Modal.get(modalId).show()
    }
  }

  const group = (chain: Chain) => chainOptions.filter((option) => option.chain === chain)

  return (
    <li>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="sm" aria-label="Chain and network">
            {dropDownLabel}
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuLabel>Litecoin</DropdownMenuLabel>
          {group('LTC').map((option) => (
            <DropdownMenuItem
              key={`${option.chain}-${option.network}`}
              onSelect={() => setChainAndNetwork(option.chain, option.network)}
            >
              {option.chain} {option.network}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Bitcoin</DropdownMenuLabel>
          {group('BTC').map((option) => (
            <DropdownMenuItem
              key={`${option.chain}-${option.network}`}
              onSelect={() => setChainAndNetwork(option.chain, option.network)}
            >
              {option.chain} {option.network}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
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

const capitalizeFirstLetter = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function Item({ dest, onNavigate }: { dest: string; onNavigate?: () => void }) {
  return (
    <li>
      <Link id={`${dest}-button`} to={`/${dest}`} className={navLinkClass} onClick={onNavigate}>
        {capitalizeFirstLetter(dest)}
      </Link>
    </li>
  )
}

function MenuLinks({ onNavigate }: { onNavigate?: () => void }) {
  if (Auth.isLoggedIn()) {
    return (
      <>
        <Item dest="mine" onNavigate={onNavigate} />
        <Item dest="mint" onNavigate={onNavigate} />
        <WalletItem onNavigate={onNavigate} />
      </>
    )
  }
  return (
    <>
      <ChainMenu />
      <SignInItem onNavigate={onNavigate} />
    </>
  )
}

export function Logo({ name = 'Bitcoin Computer Vite Template' }) {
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
    <>
      {Auth.isLoggedIn() ? null : (
        <Modal.Component title={modalTitle} content={ModalContent} id={modalId} />
      )}
      <nav className="sticky top-0 z-40 border-b border-border bg-background">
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
              <MenuLinks />
              <li>
                <ThemeMenu />
              </li>
            </ul>
          </div>
        </div>
      </nav>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="right" className="md:hidden" id="navbar-menu">
          <SheetHeader>
            <SheetTitle>Menu</SheetTitle>
          </SheetHeader>
          <ul className="flex flex-col gap-1 px-4">
            <MenuLinks onNavigate={() => setMenuOpen(false)} />
          </ul>
        </SheetContent>
      </Sheet>
    </>
  )
}
