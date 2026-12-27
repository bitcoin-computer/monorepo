"use client";

import { useEffect, useRef, useState } from "react";

export const TypeSelectionDropdown = ({
  id,
  onSelectMethod,
  dropdownList,
  selectedType,
}: {
  id: string;
  onSelectMethod: (value: string) => void;
  dropdownList: string[];
  selectedType?: string;
}) => {
  const [type, setType] = useState(selectedType || "Type");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedType) setType(selectedType);
  }, [selectedType]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleClick = (clickType: string) => {
    setType(clickType);
    onSelectMethod(clickType);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative inline-block text-left">
      <button
        id={`dropdownButton${id}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`dropdownMenu${id}`}
        className="inline-flex w-32 items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-center text-sm font-medium text-foreground hover:bg-muted"
        type="button"
        onClick={() => setOpen((value) => !value)}
      >
        {type}
        <svg
          className="h-2.5 w-2.5"
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 10 6"
        >
          <path
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="m1 1 4 4 4-4"
          />
        </svg>
      </button>

      <div
        id={`dropdownMenu${id}`}
        role="listbox"
        className={`absolute left-0 z-50 mt-1 w-44 rounded-lg bg-popover text-popover-foreground shadow-xl ${open ? "" : "hidden"}`}
      >
        <ul className="py-2 text-sm" aria-labelledby={`dropdownButton${id}`}>
          {(dropdownList ?? []).map((option: string, index: number) => (
            <li key={index}>
              <span
                onClick={() => {
                  handleClick(option);
                }}
                className="block cursor-pointer px-4 py-2 hover:bg-muted"
              >
                {option}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
