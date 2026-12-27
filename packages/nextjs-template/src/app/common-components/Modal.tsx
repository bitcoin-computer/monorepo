"use client";

import { useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { Dialog as DialogPrimitive } from "@/lib/radix";
import { createOpenStore } from "./openStore";

const modals = createOpenStore();

export type ModalHandle = {
  show: () => void;
  hide: () => void;
  toggle: () => void;
};

const get = (id: string): ModalHandle => ({
  show: () => showModal(id),
  hide: () => hideModal(id),
  toggle: () => toggleModal(id),
});

const showModal = (id: string) => {
  modals.setOpen(id, true);
};

const hideModal = (id: string, onClickClose?: () => void) => {
  modals.setOpen(id, false);
  onClickClose?.();
};

const toggleModal = (id: string) => {
  modals.toggle(id);
};

const ShowButton = ({ id, text }: { id: string; text: ReactNode }) => (
  <button type="button" onClick={() => showModal(id)}>
    {text}
  </button>
);

const HideButton = ({ id, text }: { id: string; text: ReactNode }) => (
  <button type="button" onClick={() => hideModal(id)}>
    {text}
  </button>
);

const ToggleButton = ({ id, text }: { id: string; text: ReactNode }) => (
  <button type="button" onClick={() => toggleModal(id)}>
    {text}
  </button>
);

const Component = ({
  title,
  content,
  contentData,
  id,
  onClickClose,
}: {
  title: string;
  content: any;
  id: string;
  contentData?: any;
  onClickClose?: () => void;
}) => {
  const open = useSyncExternalStore(
    (listener) => modals.subscribe(id, listener),
    () => modals.isOpen(id),
    () => false,
  );

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next: boolean) => {
        if (next) showModal(id);
        else hideModal(id, onClickClose);
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-slot="dialog-overlay"
          className="fixed inset-0 z-[45] bg-black/50"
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
            ? "fixed inset-0 z-[46] flex items-center justify-center bg-transparent p-2 outline-none sm:p-4"
            : "hidden"
        }
        onClick={(event: MouseEvent<HTMLDivElement>) => {
          if (event.target === event.currentTarget) hideModal(id, onClickClose);
        }}
      >
        <div className="relative w-full max-w-sm rounded-lg bg-popover text-popover-foreground shadow-xl">
          <div className="flex items-center justify-between rounded-t border-b border-border p-4 md:p-5">
            <DialogPrimitive.Title
              data-slot="dialog-title"
              className="text-lg font-semibold text-foreground sm:text-xl"
            >
              {title}
            </DialogPrimitive.Title>
            <button
              type="button"
              className="ms-auto inline-flex h-8 w-8 items-center justify-center rounded-lg bg-transparent text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => hideModal(id, onClickClose)}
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
          </div>
          {content(contentData)}
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Root>
  );
};

export const Modal = {
  get,
  showModal,
  hideModal,
  toggleModal,
  ShowButton,
  HideButton,
  ToggleButton,
  Component,
};
