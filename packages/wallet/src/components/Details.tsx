import { useContext } from 'react'
import { ComputerContext } from '@bitcoin-computer/components'

export const Details = () => {
  const computer = useContext(ComputerContext)

  return (
    <>
      <h2 className="mb-8 text-4xl font-bold text-foreground">Wallet Details</h2>

      <h4 className="mt-4 text-2xl font-bold text-foreground">Address</h4>
      <p className="font-mono text-muted-foreground">{computer.getAddress()}</p>

      <h4 className="mt-4 text-2xl font-bold text-foreground">Public Key</h4>
      <p className="font-mono text-muted-foreground">{computer.getPublicKey()}</p>

      <h4 className="mt-4 text-2xl font-bold text-foreground">Chain</h4>
      <p className="font-mono text-muted-foreground">{computer.getChain()}</p>

      <h4 className="mt-4 text-2xl font-bold text-foreground">Network</h4>
      <p className="font-mono text-muted-foreground">{computer.getNetwork()}</p>

      <h4 className="mt-4 text-2xl font-bold text-foreground">Path</h4>
      <p className="font-mono text-muted-foreground">{computer.getPath()}</p>

      <h4 className="mt-4 text-2xl font-bold text-foreground">Url</h4>
      <p className="font-mono text-muted-foreground">{computer.getUrl()}</p>
    </>
  )
}
