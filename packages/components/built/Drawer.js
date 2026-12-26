import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useCallback, useSyncExternalStore } from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { createOpenStore } from './ui/openStore';
const drawers = createOpenStore();
function clearFlowbiteDrawerResidue(id, closing) {
    document.querySelectorAll('[drawer-backdrop]').forEach((node) => node.remove());
    const el = document.getElementById(id);
    el?.classList.remove('transform-none');
    if (closing)
        document.body.classList.remove('overflow-hidden');
    el?.dispatchEvent(new CustomEvent('bc-drawer-change', { detail: { open: !closing }, bubbles: true }));
}
function openDrawer(id) {
    clearFlowbiteDrawerResidue(id, false);
    drawers.setOpen(id, true);
}
function closeDrawer(id) {
    clearFlowbiteDrawerResidue(id, true);
    drawers.setOpen(id, false);
}
const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
export function ShowDrawer({ text, id }) {
    const open = (event) => {
        // Capture runs before a Flowbite bubble listener, so its Drawer.show() never
        // inserts a second backdrop. data-drawer-show is omitted for the same reason.
        event.preventDefault();
        event.stopPropagation();
        event.nativeEvent.stopImmediatePropagation();
        openDrawer(id);
    };
    return (_jsx("button", { type: "button", "data-drawer-target": id, "data-drawer-placement": "right", "data-drawer-backdrop": "false", "aria-controls": id, onClickCapture: open, className: "m-0 cursor-pointer border-0 bg-transparent p-0 font-inherit text-inherit", children: text }));
}
export function DrawerComponent({ Content, id, title = 'Drawer', }) {
    const isOpen = useSyncExternalStore((listener) => drawers.subscribe(id, listener), () => drawers.isOpen(id), () => false);
    const drawerRef = useRef(null);
    const closeBtnRef = useRef(null);
    const previouslyFocused = useRef(null);
    const close = useCallback(() => {
        closeDrawer(id);
    }, [id]);
    useEffect(() => {
        if (!isOpen)
            return undefined;
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prev;
        };
    }, [isOpen]);
    useEffect(() => {
        if (isOpen) {
            previouslyFocused.current = document.activeElement;
            requestAnimationFrame(() => {
                closeBtnRef.current?.focus();
            });
        }
        else if (previouslyFocused.current) {
            previouslyFocused.current.focus?.();
            previouslyFocused.current = null;
        }
    }, [isOpen]);
    useEffect(() => {
        const drawerElement = drawerRef.current;
        if (!drawerElement)
            return undefined;
        const onKeyDown = (event) => {
            if (drawerElement.classList.contains('translate-x-full'))
                return;
            if (event.key === 'Escape') {
                closeDrawer(id);
                return;
            }
            if (event.key !== 'Tab')
                return;
            const focusables = Array.from(drawerElement.querySelectorAll(FOCUSABLE)).filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null);
            if (focusables.length === 0)
                return;
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            const active = document.activeElement;
            if (event.shiftKey) {
                if (active === first || !drawerElement.contains(active)) {
                    event.preventDefault();
                    last.focus();
                }
            }
            else if (active === last || !drawerElement.contains(active)) {
                event.preventDefault();
                first.focus();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [id]);
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: `fixed inset-0 z-[45] bg-gray-900/50 transition-opacity duration-300 ${isOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'}`, "data-slot": "sheet-overlay", "aria-hidden": !isOpen, onClick: close }), _jsx(DialogPrimitive.Root, { open: isOpen, modal: false, onOpenChange: (next) => {
                    if (next)
                        openDrawer(id);
                    else
                        closeDrawer(id);
                }, children: _jsxs(DialogPrimitive.Content, { ref: drawerRef, forceMount: true, id: id, "aria-describedby": undefined, "aria-hidden": !isOpen, "aria-modal": isOpen, "data-slot": "sheet-content", "data-side": "right", className: `fixed top-0 right-0 z-50 flex h-[100dvh] max-h-[100dvh] w-full max-w-[100vw] flex-col overflow-hidden bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-xl transition-transform duration-300 sm:w-96 dark:bg-gray-800 ${isOpen ? '' : 'translate-x-full'}`, tabIndex: -1, onOpenAutoFocus: (event) => {
                        event.preventDefault();
                        closeBtnRef.current?.focus();
                    }, children: [_jsxs("div", { className: "sticky top-0 z-10 flex shrink-0 items-center justify-between gap-2 border-b border-gray-100 bg-white/95 px-4 py-3 backdrop-blur dark:border-gray-700 dark:bg-gray-800/95", children: [_jsx(DialogPrimitive.Title, { className: "truncate pr-2 text-lg font-bold text-gray-900 dark:text-white", children: title }), _jsxs("button", { ref: closeBtnRef, type: "button", "data-drawer-hide": id, "aria-controls": id, onClickCapture: (event) => {
                                        event.preventDefault();
                                        event.stopPropagation();
                                        event.nativeEvent.stopImmediatePropagation();
                                        close();
                                    }, className: "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-transparent text-sm text-gray-400 hover:bg-gray-200 hover:text-gray-900 dark:hover:bg-gray-600 dark:hover:text-white", children: [_jsx("svg", { className: "h-3.5 w-3.5", "aria-hidden": "true", xmlns: "http://www.w3.org/2000/svg", fill: "none", viewBox: "0 0 14 14", children: _jsx("path", { stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "m1 1 6 6m0 0 6 6M7 7l6-6M7 7l-6 6" }) }), _jsx("span", { className: "sr-only", children: "Close" })] })] }), _jsx("div", { className: "flex-1 overflow-y-auto overscroll-contain px-4 py-3", children: Content({ isOpen }) })] }) })] }));
}
export const Drawer = {
    Component: DrawerComponent,
    ShowDrawer,
};
