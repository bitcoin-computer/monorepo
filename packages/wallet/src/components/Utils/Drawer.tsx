import { Auth } from '@bitcoin-computer/components'
import { Computer } from '@bitcoin-computer/lib'
import { useState } from 'react'
import { chunk } from '../../utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'

export const CustomDrawer = ({ id, computer }: { id: string; computer: Computer }) => {
  const [open, setOpen] = useState(false)
  const [showMnemonic, setShowMnemonic] = useState(false)

  const mnemonicChunksString = showMnemonic
    ? chunk(computer.getMnemonic().split(' '))
        .map((batch) => `${batch.join(' ')}\n`)
        .join(' ')
    : ''

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" id={`drawer-trigger-${id}`}>
          Wallet
        </Button>
      </SheetTrigger>
      <SheetContent
        id={`drawer-${id}`}
        side="right"
        aria-labelledby={`drawer-label-${id}`}
        className="w-full overflow-y-auto sm:max-w-md"
      >
        <SheetHeader>
          <SheetTitle id={`drawer-label-${id}`}>Wallet</SheetTitle>
          <SheetDescription>Address, public key, and recovery phrase.</SheetDescription>
        </SheetHeader>
        <div className="px-4">
          <div className="mb-6">
            <span className="mb-2 block text-sm font-medium text-foreground">Address</span>
            <p className="mb-6 text-sm break-all text-muted-foreground">{computer.getAddress()}</p>
          </div>
          <div className="mb-6">
            <span className="mb-2 block text-sm font-medium text-foreground">Public Key</span>
            <p className="mb-6 text-sm break-all text-muted-foreground">{computer.getPublicKey()}</p>
          </div>
          <div className="mb-6">
            <span className="mb-2 block text-sm font-medium text-foreground">Mnemonic</span>
            <Button type="button" variant="link" className="h-auto px-0" onClick={() => setShowMnemonic(true)}>
              Show Mnemonic
            </Button>
          </div>
          <div className="mb-6">
            <span className="mb-2 block text-sm font-medium text-foreground">Log out</span>
            <p className="mb-6 text-sm text-muted-foreground">
              Logging out will delete your mnemonic, make sure to write it down before logging out.
            </p>
          </div>
          <Button type="button" variant="outline" onClick={() => Auth.logout()}>
            Log out
          </Button>
        </div>
        <Dialog open={showMnemonic} onOpenChange={setShowMnemonic}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Mnemonic</DialogTitle>
              <DialogDescription>Anyone with this phrase can spend the funds.</DialogDescription>
            </DialogHeader>
            <Card>
              <CardContent>
                <pre className="font-mono text-sm whitespace-pre-wrap text-muted-foreground">
                  {mnemonicChunksString}
                </pre>
              </CardContent>
            </Card>
            <Button type="button" variant="outline" onClick={() => setShowMnemonic(false)}>
              Hide Mnemonic
            </Button>
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  )
}
