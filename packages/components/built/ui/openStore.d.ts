type Listener = () => void;
/** Imperative open/closed set shared by a mounted dialog and its triggers. */
export declare function createOpenStore(): {
    subscribe: (id: string, listener: Listener) => () => void;
    isOpen: (id: string) => boolean;
    setOpen: (id: string, open: boolean) => void;
    toggle: (id: string) => void;
};
export {};
