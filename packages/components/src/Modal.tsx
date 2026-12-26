import { useSyncExternalStore, type MouseEvent, type ReactNode } from 'react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { createOpenStore } from './ui/openStore'

const modals = createOpenStore()

export type ModalHandle = {
  show: () => void
  hide: () => void
  toggle: () => void
}

function stopFlowbite(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault()
  event.stopPropagation()
  event.nativeEvent.stopImmediatePropagation()
}

export const getModal = (id: string): ModalHandle => ({
  show: () => showModal(id),
  hide: () => hideModal(id),
  toggle: () => toggleModal(id),
})

export const showModal = (id: string) => {
  modals.setOpen(id, true)
}

export const hideModal = (id: string, onClickClose?: () => void) => {
  modals.setOpen(id, false)
  onClickClose?.()
}

export const toggleModal = (id: string) => {
  modals.toggle(id)
}

export const ShowModalButton = ({ id, text }: { id: string; text: ReactNode }) => (
  <button
    data-modal-target={id}
    data-modal-show={id}
    type="button"
    onClickCapture={(event) => {
      stopFlowbite(event)
      showModal(id)
    }}
  >
    {text}
  </button>
)

export const HideModalButton = ({ id, text }: { id: string; text: ReactNode }) => (
  <button
    data-modal-target={id}
    data-modal-hide={id}
    type="button"
    onClickCapture={(event) => {
      stopFlowbite(event)
      hideModal(id)
    }}
  >
    {text}
  </button>
)

export const ToggleModalButton = ({ id, text }: { id: string; text: ReactNode }) => (
  <button
    data-modal-target={id}
    data-modal-toggle={id}
    type="button"
    onClickCapture={(event) => {
      stopFlowbite(event)
      toggleModal(id)
    }}
  >
    {text}
  </button>
)

export const ModalComponent = ({
  title,
  content,
  contentData,
  id,
  onClickClose,
  hideClose,
}: {
  title: string
  content: any
  id: string
  contentData?: any
  onClickClose?: () => void
  hideClose?: boolean
}) => {
  const open = useSyncExternalStore(
    (listener) => modals.subscribe(id, listener),
    () => modals.isOpen(id),
    () => false,
  )

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (next) showModal(id)
        else hideModal(id)
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-slot="dialog-overlay"
          className="fixed inset-0 z-[45] bg-gray-900/50"
        />
      </DialogPrimitive.Portal>
      <DialogPrimitive.Content
        forceMount
        id={id}
        aria-describedby={undefined}
        aria-hidden={!open}
        data-slot="dialog-content"
        className={
          open
            ? 'fixed inset-0 z-[46] flex items-center justify-center bg-transparent p-2 outline-none sm:p-4'
            : 'hidden'
        }
        onClick={(event) => {
          if (event.target === event.currentTarget) hideModal(id)
        }}
      >
        <div className="relative w-full max-w-sm rounded-lg bg-white text-gray-900 shadow dark:bg-gray-700 dark:text-white">
          <div className="flex items-center justify-between rounded-t border-b p-4 md:p-5 dark:border-gray-600">
            <DialogPrimitive.Title className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-white">
              {title}
            </DialogPrimitive.Title>
            {!hideClose ? (
              <button
                type="button"
                className="ms-auto inline-flex h-8 w-8 items-center justify-center rounded-lg bg-transparent text-sm text-gray-400 hover:bg-gray-200 hover:text-gray-900 dark:hover:bg-gray-600 dark:hover:text-white"
                data-modal-hide={id}
                data-modal-target={id}
                onClickCapture={(event) => {
                  stopFlowbite(event)
                  hideModal(id, onClickClose)
                }}
              >
                <svg
                  className="h-3 w-3"
                  aria-hidden="true"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 14 14"
                >
                  <path
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="m1 1 6 6m0 0 6 6M7 7l6-6M7 7l-6 6"
                  />
                </svg>
                <span className="sr-only">Close modal</span>
              </button>
            ) : null}
          </div>
          {content(contentData)}
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Root>
  )
}

export const Modal = {
  get: getModal,
  showModal,
  hideModal,
  toggleModal,
  ShowButton: ShowModalButton,
  HideButton: HideModalButton,
  ToggleButton: ToggleModalButton,
  Component: ModalComponent,
}
