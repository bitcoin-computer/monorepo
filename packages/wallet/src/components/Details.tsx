import { useContext } from 'react'
import { ComputerContext } from '@bitcoin-computer/components'

export const Details = () => {
  const computer = useContext(ComputerContext)

  return (
    <>
      <h2 className="mb-8 text-4xl font-bold dark:text-white">Wallet Details</h2>

      <h4 className="mt-4 text-2xl font-bold dark:text-white">Address</h4>
      <p className="font-mono text-gray-500 dark:text-gray-400">{computer.getAddress()}</p>

      <h4 className="mt-4 text-2xl font-bold dark:text-white">Public Key</h4>
      <p className="font-mono text-gray-500 dark:text-gray-400">{computer.getPublicKey()}</p>

      <h4 className="mt-4 text-2xl font-bold dark:text-white">Chain</h4>
      <p className="font-mono text-gray-500 dark:text-gray-400">{computer.getChain()}</p>

      <h4 className="mt-4 text-2xl font-bold dark:text-white">Network</h4>
      <p className="font-mono text-gray-500 dark:text-gray-400">{computer.getNetwork()}</p>

      <h4 className="mt-4 text-2xl font-bold dark:text-white">Path</h4>
      <p className="font-mono text-gray-500 dark:text-gray-400">{computer.getPath()}</p>

      <h4 className="mt-4 text-2xl font-bold dark:text-white">Url</h4>
      <p className="font-mono text-gray-500 dark:text-gray-400">{computer.getUrl()}</p>
    </>
  )
}
