import { FormEvent, useContext, useRef, useState } from 'react'
import { NavigateFunction, useNavigate } from 'react-router-dom'
import { Computer } from '@bitcoin-computer/lib'
import { ComputerContext, isValidRevString } from '@bitcoin-computer/components'
import { Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { isPossibleCryptoAddress, isTxId, isValidHexadecimalPublicKey } from '../utils'

type SearchFilter = 'all' | 'tx' | 'object' | 'address' | 'pubkey' | 'module'

const FILTER_LABELS: Record<SearchFilter, string> = {
  all: 'All Filters',
  tx: 'Transaction',
  object: 'Object / rev',
  address: 'Address',
  pubkey: 'Public Key',
  module: 'Module',
}

const PLACEHOLDER_BY_FILTER: Record<SearchFilter, string> = {
  all: 'Search by TxID / Object rev (txid:vout) / Address / Public Key / Module',
  tx: 'Search by Transaction ID (64-character hex)',
  object: 'Search by object revision (txid:vout)',
  address: 'Search by Bitcoin / Litecoin address',
  pubkey: 'Search by public key (02…/03… compressed, 66 hex)',
  module: 'Search by module specifier (txid:vout)',
}

const FILTER_PATH: Record<Exclude<SearchFilter, 'all'>, (q: string) => string> = {
  tx: (q) => `/transactions/${q.toLowerCase()}`,
  object: (q) => `/objects/${q}`,
  address: (q) => `/utxos/${q}`,
  pubkey: (q) => `/?publicKey=${encodeURIComponent(q)}`,
  module: (q) => `/modules/${q}`,
}

const SEARCH_HINTS = [
  { label: 'TxID', example: '64-char hex' },
  { label: 'Object', example: 'txid:vout' },
  { label: 'Module', example: 'txid:vout' },
  { label: 'Address', example: 'ltc1… / bc1…' },
  { label: 'Public key', example: '02… / 03…' },
] as const

async function resolveSearch(
  raw: string,
  filter: SearchFilter,
  computer: Computer,
  navigate: NavigateFunction,
): Promise<void> {
  const searchInput = raw.trim()
  if (!searchInput) {
    navigate('/')
    return
  }

  if (filter !== 'all') {
    navigate(FILTER_PATH[filter](searchInput))
    return
  }

  if (searchInput.includes(':')) {
    if (!isValidRevString(searchInput)) {
      navigate(`/objects/${encodeURIComponent(searchInput)}`)
      return
    }
    try {
      await computer.getModule(searchInput)
      navigate(`/modules/${searchInput}`)
    } catch {
      navigate(`/objects/${searchInput}`)
    }
    return
  }

  if (isValidHexadecimalPublicKey(searchInput)) {
    navigate(`/?publicKey=${encodeURIComponent(searchInput)}`)
    return
  }

  if (isTxId(searchInput)) {
    navigate(`/transactions/${searchInput.toLowerCase()}`)
    return
  }

  if (isPossibleCryptoAddress(searchInput)) {
    navigate(`/utxos/${searchInput}`)
    return
  }

  navigate(`/transactions/${searchInput}`)
}

function useSearchSubmit(filter: SearchFilter) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const computer = useContext(ComputerContext)
  const navigate = useNavigate()

  const onSubmit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await resolveSearch(inputRef.current?.value || '', filter, computer, navigate)
    } finally {
      setBusy(false)
    }
  }

  return { inputRef, busy, onSubmit }
}

export function ExplorerSearch({ variant }: { variant: 'home' | 'nav' }) {
  const [filter, setFilter] = useState<SearchFilter>('all')
  const [focused, setFocused] = useState(false)
  const { inputRef, busy, onSubmit } = useSearchSubmit(variant === 'home' ? filter : 'all')

  if (variant === 'nav') {
    return (
      <form onSubmit={onSubmit} className="relative min-w-0 w-full flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={inputRef}
          type="search"
          name="q"
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
          className="h-9 ps-8 text-xs sm:text-sm"
          placeholder="TxID / rev / address / pubkey / module"
          aria-label="Search"
        />
      </form>
    )
  }

  return (
    <div className="w-full border-b border-border bg-muted/70">
      <div className="mx-auto max-w-screen-xl px-4 py-5 sm:px-6 sm:py-6">
        <form onSubmit={onSubmit} className="w-full">
          <div
            className={`flex w-full flex-col overflow-hidden rounded-lg border bg-card shadow-sm sm:flex-row ${
              focused ? 'border-ring ring-2 ring-ring/20' : 'border-input'
            }`}
          >
            <Select value={filter} onValueChange={(value) => setFilter(value as SearchFilter)}>
              <SelectTrigger
                id="search-filter"
                aria-label="Search filter"
                className="h-11 w-full rounded-none border-0 border-b border-input bg-muted shadow-none sm:w-[9.5rem] sm:border-r sm:border-b-0"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(FILTER_LABELS) as SearchFilter[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {FILTER_LABELS[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="relative flex min-w-0 flex-1 items-center">
              <Search className="pointer-events-none absolute left-3 size-4 text-muted-foreground" />
              <Input
                ref={inputRef}
                type="search"
                name="q"
                autoComplete="off"
                spellCheck={false}
                disabled={busy}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                className="h-11 rounded-none border-0 bg-transparent ps-9 shadow-none focus-visible:ring-0"
                placeholder={PLACEHOLDER_BY_FILTER[filter]}
                aria-label={PLACEHOLDER_BY_FILTER[filter]}
              />
            </div>

            <Button type="submit" disabled={busy} className="h-11 rounded-none px-5">
              {busy ? '…' : 'Search'}
            </Button>
          </div>
        </form>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-1 gap-y-1.5 text-xs text-muted-foreground">
          <span className="mr-1 font-medium text-foreground">You can search:</span>
          {SEARCH_HINTS.map((hint, i) => (
            <span key={hint.label} className="inline-flex items-center gap-1">
              {i > 0 ? <span className="mx-0.5 text-muted-foreground">·</span> : null}
              <Badge variant="outline" className="h-auto gap-1 rounded-md px-2 py-0.5 font-normal">
                <span className="font-semibold text-foreground">{hint.label}</span>
                <span className="text-muted-foreground">·</span>
                <span className="font-mono text-[11px]">{hint.example}</span>
              </Badge>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
