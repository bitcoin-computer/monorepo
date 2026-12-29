import { flushSync } from "react-dom";

type Listener = () => void;

/** Imperative open/closed set shared by a mounted dialog and its triggers. */
export function createOpenStore() {
  const openIds = new Set<string>();
  const listeners = new Map<string, Set<Listener>>();

  function subscribe(id: string, listener: Listener) {
    let set = listeners.get(id);
    if (!set) {
      set = new Set();
      listeners.set(id, set);
    }
    set.add(listener);
    return () => {
      set.delete(listener);
    };
  }

  function isOpen(id: string) {
    return openIds.has(id);
  }

  function emit(id: string) {
    const set = listeners.get(id);
    if (!set || set.size === 0) return;
    flushSync(() => {
      set.forEach((listener) => listener());
    });
  }

  function setOpen(id: string, open: boolean) {
    if (open) openIds.add(id);
    else openIds.delete(id);
    emit(id);
  }

  function toggle(id: string) {
    setOpen(id, !openIds.has(id));
  }

  return { subscribe, isOpen, setOpen, toggle };
}
