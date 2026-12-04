import { useState, type ReactNode } from 'react'
import { hasCurrentAck, readAck, writeAck, type Ack } from './ack'
import { ATTESTATION_TEXT, ATTESTATION_TITLE, ATTESTATION_VERSION, DECLINE_BODY } from './copy'

export function ResidencyGate({
  attestation,
  children,
}: {
  attestation: boolean
  children: ReactNode
}) {
  const [ack, setAck] = useState<Ack | null>(() => readAck())
  const [declined, setDeclined] = useState(false)

  if (attestation && !hasCurrentAck(ack)) {
    return (
      <section className="min-h-screen bg-white text-gray-900 dark:bg-gray-900 dark:text-white">
        <div className="max-w-xl mx-auto px-6 py-16">
          <h1 className="text-3xl font-semibold mb-4">{ATTESTATION_TITLE}</h1>
          <p className="text-lg leading-relaxed">{ATTESTATION_TEXT}</p>
          {declined ? <p className="mt-4 text-lg">{DECLINE_BODY}</p> : null}
          <div className="mt-8 flex gap-3">
            <button
              type="button"
              className="px-4 py-2 rounded bg-gray-900 text-white dark:bg-white dark:text-gray-900"
              onClick={() => {
                const next = { version: ATTESTATION_VERSION, timestamp: new Date().toISOString() }
                writeAck(next)
                setAck(next)
                setDeclined(false)
              }}
            >
              I confirm
            </button>
            <button
              type="button"
              className="px-4 py-2 rounded border border-gray-400"
              onClick={() => setDeclined(true)}
            >
              Decline
            </button>
          </div>
        </div>
      </section>
    )
  }

  return children
}
