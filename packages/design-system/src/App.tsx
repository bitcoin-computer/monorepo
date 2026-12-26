import { useEffect, useState } from "react"
import { toast } from "sonner"

import logoBlue from "../assets/logo/svg/BitcoinComputer-Logo.svg"
import logoWhite from "../assets/logo/svg/BitcoinComputer-Logo-White.svg"
import { useTheme } from "@/components/theme-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Toaster } from "@/components/ui/sonner"

const swatches = [
  ["Page", "var(--bc-surface-page)"],
  ["Raised", "var(--bc-surface-raised)"],
  ["Alt", "var(--bc-surface-alt)"],
  ["Inset", "var(--bc-surface-inset)"],
  ["Primary", "var(--bc-action-primary)"],
  ["Hover", "var(--bc-action-primary-hover)"],
  ["Heading", "var(--bc-text-heading)"],
  ["Body", "var(--bc-text-primary)"],
  ["Border", "var(--bc-border-default)"],
  ["Focus", "var(--bc-border-focus)"],
] as const

function useResolvedDark(theme: "light" | "dark" | "system") {
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia("(prefers-color-scheme: dark)").matches
  )

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const onChange = () => setSystemDark(media.matches)
    media.addEventListener("change", onChange)
    return () => media.removeEventListener("change", onChange)
  }, [])

  return theme === "dark" || (theme === "system" && systemDark)
}

export function App() {
  const { theme, setTheme } = useTheme()
  const dark = useResolvedDark(theme)
  const [network, setNetwork] = useState("regtest")

  return (
    <div className="min-h-svh">
      <Toaster />
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center gap-4 px-6 py-4">
          <img
            src={dark ? logoWhite : logoBlue}
            alt="Bitcoin Computer"
            className="h-8 w-auto"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold tracking-[0.06em] text-[var(--bc-text-secondary)] uppercase">
              Design system
            </p>
            <h1 className="text-[24px] leading-8 font-bold tracking-[-0.01em] text-[var(--bc-text-heading)]">
              Component preview
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant={dark ? "outline" : "default"}
              onClick={() => setTheme("light")}
            >
              Light
            </Button>
            <Button
              variant={dark ? "default" : "outline"}
              onClick={() => setTheme("dark")}
            >
              Dark
            </Button>
            <Button variant="ghost" asChild>
              <a href="/index.html">Brand book</a>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-6 py-8">
        <section className="grid gap-6 md:grid-cols-2">
          <div>
            <h2 className="text-[20px] leading-7 font-bold text-[var(--bc-text-heading)]">
              Formular
            </h2>
            <p className="mt-3 max-w-[64ch] text-base leading-6">
              Smart contracts for Bitcoin, in the brand sans. Body is 16px.
              Interface text is 14px. Buttons and labels are bold.
            </p>
            <p className="mt-4 font-mono text-[13px] leading-5 text-[var(--bc-text-secondary)]">
              bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {swatches.map(([name, color]) => (
              <div key={name} className="min-w-0">
                <div
                  className="h-12 rounded-lg border border-border"
                  style={{ background: color }}
                />
                <p className="mt-1 truncate text-xs text-[var(--bc-text-secondary)]">
                  {name}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-[20px] leading-7 font-bold text-[var(--bc-text-heading)]">
            Button
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <Button>Primary</Button>
            <Button variant="outline">Outline</Button>
            <Button
              variant="outline"
              className="border-[var(--bc-action-outline)] text-[var(--bc-action-outline)]"
            >
              Brand outline
            </Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive">Destructive</Button>
            <Button variant="link">Link</Button>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-[20px] leading-7 font-bold text-[var(--bc-text-heading)]">
            Badge
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <Badge>Default</Badge>
            <Badge variant="secondary">Secondary</Badge>
            <Badge variant="outline">Outline</Badge>
            <Badge variant="destructive">Destructive</Badge>
            <Badge className="border-transparent bg-[var(--bc-status-success-bg)] text-[var(--bc-status-success-text)]">
              Confirmed
            </Badge>
            <Badge className="border-transparent bg-[var(--bc-status-warning-bg)] text-[var(--bc-status-warning-text)]">
              Mempool
            </Badge>
            <Badge className="border-transparent bg-[var(--bc-status-danger-bg)] text-[var(--bc-status-danger-text)]">
              Failed
            </Badge>
            <Badge className="border-transparent bg-[var(--bc-status-info-bg)] text-[var(--bc-status-info-text)]">
              Reference
            </Badge>
          </div>
        </section>

        <section className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-[var(--bc-text-heading)]">
                Payment
              </CardTitle>
              <CardDescription>
                Cards use the raised surface, 8px radius, and 16px padding.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold tracking-[0.06em] text-[var(--bc-text-secondary)] uppercase">
                  Address
                </span>
                <Input placeholder="bc1q…" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold tracking-[0.06em] text-[var(--bc-text-secondary)] uppercase">
                  Amount
                </span>
                <Input type="text" defaultValue="0.01000000" />
              </label>
            </CardContent>
            <CardFooter className="border-t">
              <Button>Create</Button>
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-[var(--bc-text-heading)]">
                Dialog
              </CardTitle>
              <CardDescription>
                Menus and dialogs use the overlay shadow. The scrim is light.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Dialog>
                <DialogTrigger asChild>
                  <Button>Review transaction</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle className="text-[var(--bc-text-heading)]">
                      Broadcast transaction
                    </DialogTitle>
                    <DialogDescription>
                      Confirm the fee before the transaction is sent.
                    </DialogDescription>
                  </DialogHeader>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-bold tracking-[0.06em] text-[var(--bc-text-secondary)] uppercase">
                      Fee
                    </span>
                    <Input defaultValue="2 sat/vB" />
                  </label>
                  <DialogFooter>
                    <Button>Broadcast</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </CardContent>
          </Card>
        </section>

        <Separator />

        <section className="flex flex-col gap-3">
          <h2 className="text-[20px] leading-7 font-bold text-[var(--bc-text-heading)]">
            Menus
          </h2>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-3">
              <Label htmlFor="network">Network</Label>
              <Select value={network} onValueChange={setNetwork}>
                <SelectTrigger id="network" className="w-full max-w-xs">
                  <SelectValue placeholder="Choose a network" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mainnet">Mainnet</SelectItem>
                  <SelectItem value="testnet">Testnet</SelectItem>
                  <SelectItem value="regtest">Regtest</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-sm text-[var(--bc-text-secondary)]">
                Selected network: {network}
              </p>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline">Wallet actions</Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuLabel>Wallet</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem>Copy address</DropdownMenuItem>
                  <DropdownMenuItem>View transaction</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive">
                    Disconnect
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline">Open sheet</Button>
                </SheetTrigger>
                <SheetContent>
                  <SheetHeader>
                    <SheetTitle className="text-[var(--bc-text-heading)]">
                      Wallet
                    </SheetTitle>
                    <SheetDescription>
                      A right-hand sheet for balance, address, and send.
                    </SheetDescription>
                  </SheetHeader>
                  <div className="flex flex-col gap-3 px-4">
                    <Label htmlFor="sheet-amount">Amount</Label>
                    <Input id="sheet-amount" defaultValue="0.01000000" />
                    <p className="font-mono text-[13px] leading-5 text-[var(--bc-text-secondary)]">
                      bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh
                    </p>
                  </div>
                  <SheetFooter>
                    <Button>Send</Button>
                  </SheetFooter>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-[20px] leading-7 font-bold text-[var(--bc-text-heading)]">
            Toast
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => toast.success("Transaction confirmed")}>
              Success
            </Button>
            <Button
              variant="outline"
              onClick={() => toast.info("Broadcast submitted")}
            >
              Info
            </Button>
            <Button
              variant="outline"
              onClick={() => toast.warning("The fee is high")}
            >
              Warning
            </Button>
            <Button
              variant="destructive"
              onClick={() => toast.error("Broadcast failed")}
            >
              Error
            </Button>
          </div>
        </section>
      </main>
    </div>
  )
}

export default App
