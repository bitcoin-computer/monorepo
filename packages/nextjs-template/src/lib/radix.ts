import {
  Dialog as DialogPrimitive,
  DropdownMenu as DropdownMenuPrimitive,
  Label as LabelPrimitive,
  Slot as SlotPrimitive,
} from "radix-ui";

// This package types React 19. The hoisted radix-ui types were built against
// React 18, so the two ReactNode types are not assignable. The cast keeps the
// primitives usable without pulling React 18 into this app.
export const Dialog = DialogPrimitive as any;
export const DropdownMenu = DropdownMenuPrimitive as any;
export const Label = LabelPrimitive as any;
export const Slot = SlotPrimitive as any;
