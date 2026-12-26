import { Auth } from '@bitcoin-computer/components'
import { Computer } from '@bitcoin-computer/lib'
import { Menu } from 'lucide-react'
import { Dispatch, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { explorerURL } from '../config'
import { isValidHexadecimalPublicKey } from '../utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'

export default function Navbar({
  setShowLogin,
  computer,
}: {
  setShowLogin: Dispatch<boolean>
  computer: Computer
}) {
  const [searchInput, setSearchInput] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const navigate = useNavigate()

  const isLoggedIn = Auth.isLoggedIn()

  const search = async (event: React.KeyboardEvent<HTMLInputElement>) => {
    const code = event.keyCode || event.which
    if (code === 13) {
      const query = searchInput.trim()
      if (query === '') navigate('/')
      else if (query.includes(':')) {
        try {
          await computer.load(query)
          navigate(`/modules/${query}`)
        } catch {
          navigate(`/objects/${query}`)
        }
      } else if (isValidHexadecimalPublicKey(query)) navigate(`/?public-key=${query}`)
      // A bare 64-hex value is a transaction id, not a key.
      else navigate(`/transactions/${query}`)
    }
  }

  function account() {
    if (isLoggedIn) {
      return (
        <Link
          to={`${explorerURL}/playground`}
          className="text-sm font-medium text-foreground hover:text-primary"
          onClick={() => setMenuOpen(false)}
        >
          Play
        </Link>
      )
    }
    return (
      <button
        type="button"
        className="text-sm font-medium text-foreground hover:text-primary"
        onClick={() => {
          setMenuOpen(false)
          setShowLogin(true)
        }}
      >
        Sign In
      </button>
    )
  }

  return (
    <nav className="border-b border-border bg-background">
      <div className="mx-auto flex flex-wrap items-center justify-between gap-3 p-4">
        <Link to={`/`} className="flex items-center">
          <img src="/logo.png" className="mr-3 h-8 sm:h-9" alt="Bitcoin Computer" />
          <span className="self-center text-2xl font-extrabold whitespace-nowrap text-foreground">
            Bitcoin Computer Wallet
          </span>
        </Link>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={() => setMenuOpen(true)}
        >
          <Menu />
          <span className="sr-only">Open main menu</span>
        </Button>

        <div className="hidden items-center md:flex">{account()}</div>

        <div className="hidden w-80 md:block">
          <Input
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => search(e)}
            type="text"
            id="search-navbar"
            className="w-80"
            placeholder="Search..."
          />
        </div>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="right" className="md:hidden">
          <SheetHeader>
            <SheetTitle>Menu</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4">
            {account()}
            <Input
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => search(e)}
              type="text"
              aria-label="Search"
              placeholder="Search the wallet"
            />
          </div>
        </SheetContent>
      </Sheet>
    </nav>
  )
}
