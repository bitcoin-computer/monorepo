import { type Ref } from 'react'
import { USER_CONTENT_SANDBOX, sandboxSrc } from './sandbox'

/** One iframe policy for the playground and for every render() embed. */
export function UserContentFrame({
  origin,
  title,
  frameRef,
  hidden,
}: {
  origin: string
  title: string
  frameRef: Ref<HTMLIFrameElement>
  hidden?: boolean
}) {
  return (
    <iframe
      ref={frameRef}
      title={title}
      sandbox={USER_CONTENT_SANDBOX}
      src={sandboxSrc(origin)}
      referrerPolicy="origin"
      className={
        hidden
          ? 'absolute h-px w-px overflow-hidden border-0 p-0'
          : 'h-[32rem] w-full rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-950'
      }
    />
  )
}
