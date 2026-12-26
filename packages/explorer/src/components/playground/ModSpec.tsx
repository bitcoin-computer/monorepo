import { Dispatch, SetStateAction } from 'react'
import { inputClassName } from './classes'

export function ModSpec({
  modSpec,
  setModSpec,
}: {
  modSpec: string | undefined
  setModSpec: Dispatch<SetStateAction<string | undefined>>
}) {
  return (
    <div>
      <label className="block mb-1 text-xs font-medium text-muted-foreground">
        Module specifier <span className="font-normal text-muted-foreground">(optional)</span>
      </label>
      <input
        type="text"
        value={modSpec ?? ''}
        onChange={(e) => setModSpec(e.target.value || undefined)}
        className={`${inputClassName} max-w-xl`}
        placeholder="txid:vout"
      />
    </div>
  )
}
