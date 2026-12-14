import { useContext, useEffect, useMemo, useState } from 'react'
import { EvaluatedEffect } from '@bitcoin-computer/lib'
import {
  ComputerContext,
  UserContentFrame,
  classExpression,
  isValidRev,
  liveUserContentOrigin,
  plainClassResult,
  sleep,
  useSandboxChannel,
} from '@bitcoin-computer/components'
import { getValueForType } from '../../utils'
import { TypedValueInput } from './TypedValueInput'
import { PlaygroundWorkspace } from './PlaygroundWorkspace'
import { FieldList, Panel, PlaygroundResult, RemoveRowButton, TypeSelect } from './ui'
import { usePlaygroundDraft } from './usePlaygroundDraft'
import { ExampleVar } from './examples'

interface Argument {
  type: string
  value: string
}

const TYPE_OPTIONS = ['object', 'string', 'number', 'bigint', 'boolean', 'undefined', 'null']

function argumentList(argumentsList: Argument[]) {
  return argumentsList
    .map((argument, index) => {
      const argValue = getValueForType(argument.type, argument.value)
      if (isValidRev(argValue)) return `param${index}`
      if (typeof argValue === 'string') return `'${argValue}'`
      if (typeof argValue === 'bigint') return `${argValue}n`
      return argValue
    })
    .join(', ')
}

function revMapFor(argumentsList: Argument[]) {
  const revMap: { [key: string]: string } = {}
  argumentsList.forEach((argument, index) => {
    if (isValidRev(argument.value)) revMap[`param${index}`] = argument.value
  })
  return revMap
}

export function CreateNew(props: {
  reportResult: (result: PlaygroundResult) => void
  exampleCode: string
  exampleVars: ExampleVar[]
  exampleLoaded: boolean
  onLoadCounter?: () => void
  onPreviewDone?: () => void
  onBroadcastDone?: () => void
}) {
  const {
    exampleVars,
    exampleCode,
    reportResult,
    exampleLoaded,
    onLoadCounter,
    onPreviewDone,
    onBroadcastDone,
  } = props
  const computer = useContext(ComputerContext)
  const {
    source: code,
    setSource: setCode,
    modSpec,
    setModSpec,
  } = usePlaygroundDraft('create', 'code', exampleCode, exampleLoaded)
  const [argumentsList, setArgumentsList] = useState<Argument[]>([])
  const origin = liveUserContentOrigin()
  const { frameRef, ask } = useSandboxChannel(origin)

  useEffect(() => {
    setArgumentsList(
      (exampleVars ?? []).map((exampleVar) => ({
        type: exampleVar.type,
        value: exampleVar.value ? exampleVar.value : '',
      })),
    )
  }, [exampleCode, exampleVars])

  const handleArgumentChange = (index: number, field: 'type' | 'value', value: string) => {
    setArgumentsList((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], [field]: value }
      if (field === 'type' && (value === 'undefined' || value === 'null')) {
        next[index].value = value
      }
      return next
    })
  }

  const isCallDisabled = useMemo(
    () => !code?.trim() || argumentsList.some((arg) => !arg.type.trim()),
    [argumentsList, code],
  )

  return (
    <>
      {origin ? (
        <UserContentFrame origin={origin} title="Playground sandbox" frameRef={frameRef} hidden />
      ) : (
        <p className="mb-3 text-sm text-gray-600 dark:text-gray-400">
          Set USER_CONTENT_ORIGIN to run pasted code in the sandbox.
        </p>
      )}
      <PlaygroundWorkspace
        source={code}
        onSourceChange={setCode}
        exampleSource={exampleCode}
        exampleLoaded={exampleLoaded}
        editorTitle="Contract class"
        editorId="code-textarea"
        placeholder="class MyContract extends Contract { … }"
        minHeight={320}
        ariaLabel="Contract class source"
        modSpec={modSpec}
        onModSpecChange={setModSpec}
        primaryLabel="Create object"
        disabled={isCallDisabled}
        onLoadCounter={onLoadCounter}
        reportResult={reportResult}
        onPreviewDone={onPreviewDone}
        onBroadcastDone={onBroadcastDone}
        buildEncode={async ({ fund, sign }) => {
          const inspected = plainClassResult(await ask('inspect-class', { code: code || '' }))
          if (!inspected.ok) throw new Error(inspected.error)
          return {
            exp: classExpression(
              inspected.classSource,
              inspected.name,
              argumentList(argumentsList),
            ),
            env: revMapFor(argumentsList),
            ...(modSpec ? { mod: modSpec } : {}),
            fund,
            sign,
          }
        }}
        finishBroadcast={async ({ effect, txId }) => {
          await sleep(500)
          const synced = (await computer.sync(txId)) as EvaluatedEffect
          const res = synced?.res ?? effect?.res
          const rev =
            res && typeof res === 'object' && '_rev' in res && typeof res._rev === 'string'
              ? res._rev
              : `${txId}:0`
          return {
            result: {
              status: 'success',
              title: 'Object created',
              data: { _rev: rev, type: 'objects' },
            },
            res: res ?? effect?.res,
            env: effect?.env,
          }
        }}
        extra={
          <Panel title="Constructor arguments">
            <FieldList
              count={argumentsList.length}
              empty="No parameters — add one or load an example."
              addLabel="Add argument"
              onAdd={() => setArgumentsList((prev) => [...prev, { type: 'string', value: '' }])}
            >
              {argumentsList.map((argument, index) => (
                <div key={index} className="flex flex-wrap items-center gap-2">
                  <TypedValueInput
                    id={`playground-argument-${index}`}
                    type={argument.type}
                    value={argument.value}
                    onChange={(v) => handleArgumentChange(index, 'value', v)}
                  />
                  <TypeSelect
                    id={`playground-dropdown-${index}`}
                    value={argument.type}
                    options={TYPE_OPTIONS}
                    onChange={(option) => handleArgumentChange(index, 'type', option)}
                  />
                  <RemoveRowButton
                    label="Remove argument"
                    onClick={() => setArgumentsList((prev) => prev.filter((_, i) => i !== index))}
                  />
                </div>
              ))}
            </FieldList>
          </Panel>
        }
      />
    </>
  )
}
