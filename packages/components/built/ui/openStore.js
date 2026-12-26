import { flushSync } from 'react-dom';
/** Imperative open/closed set shared by a mounted dialog and its triggers. */
export function createOpenStore() {
    const openIds = new Set();
    const listeners = new Map();
    function subscribe(id, listener) {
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
    function isOpen(id) {
        return openIds.has(id);
    }
    function emit(id) {
        const set = listeners.get(id);
        if (!set || set.size === 0)
            return;
        flushSync(() => {
            set.forEach((listener) => listener());
        });
    }
    function setOpen(id, open) {
        if (open)
            openIds.add(id);
        else
            openIds.delete(id);
        emit(id);
    }
    function toggle(id) {
        setOpen(id, !openIds.has(id));
    }
    return { subscribe, isOpen, setOpen, toggle };
}
