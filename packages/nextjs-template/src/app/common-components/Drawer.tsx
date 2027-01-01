"use client";

import { useCallback, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { Dialog as DialogPrimitive } from "@/lib/radix";
import { createOpenStore } from "./openStore";

const drawers = createOpenStore();

function ShowDrawer({
  text,
  id,
  className,
}: {
  text: ReactNode;
  id: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-controls={id}
      onClick={() => drawers.setOpen(id, true)}
      className={[
        "m-0 block w-full cursor-pointer border-0 bg-transparent text-left font-inherit text-inherit md:w-auto",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {text}
    </button>
  );
}

function Component({
  Content,
  id,
  title = "Drawer",
}: {
  Content: () => ReactNode;
  id: string;
  title?: string;
}) {
  const isOpen = useSyncExternalStore(
    (listener) => drawers.subscribe(id, listener),
    () => drawers.isOpen(id),
    () => false,
  );
  const close = useCallback(() => {
    drawers.setOpen(id, false);
  }, [id]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  return (
    <DialogPrimitive.Root
      open={isOpen}
      onOpenChange={(next: boolean) => {
        drawers.setOpen(id, next);
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-slot="sheet-overlay"
          className="fixed inset-0 z-[45] bg-black/50"
        />
        <DialogPrimitive.Content
          id={id}
          aria-describedby={undefined}
          data-slot="sheet-content"
          className="fixed top-0 right-0 z-50 h-dvh w-full max-w-80 overflow-y-auto bg-popover p-4 text-popover-foreground shadow-xl outline-none"
        >
          <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
          <button
            type="button"
            aria-controls={id}
            onClick={close}
            className="absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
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
            <span className="sr-only">Close menu</span>
          </button>
          <div className="pr-8">{Content()}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export const Drawer = {
  Component,
  ShowDrawer,
};
