import { useContext } from 'react'
import { ComputerContext, Gallery } from '@bitcoin-computer/components'

export function Assets() {
  const computer = useContext(ComputerContext)
  return (
    <>
      <h2 className="text-4xl font-bold dark:text-white">Assets</h2>
      <Gallery.WithPagination publicKey={computer.getPublicKey()} />
    </>
  )
}
