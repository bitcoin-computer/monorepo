import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useSyncExternalStore } from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { createOpenStore } from './ui/openStore';
const modals = createOpenStore();
function stopFlowbite(event) {
    event.preventDefault();
    event.stopPropagation();
    event.nativeEvent.stopImmediatePropagation();
}
export const getModal = (id) => ({
    show: () => showModal(id),
    hide: () => hideModal(id),
    toggle: () => toggleModal(id),
});
export const showModal = (id) => {
    modals.setOpen(id, true);
};
export const hideModal = (id, onClickClose) => {
    modals.setOpen(id, false);
    onClickClose?.();
};
export const toggleModal = (id) => {
    modals.toggle(id);
};
export const ShowModalButton = ({ id, text }) => (_jsx("button", { "data-modal-target": id, "data-modal-show": id, type: "button", onClickCapture: (event) => {
        stopFlowbite(event);
        showModal(id);
    }, children: text }));
export const HideModalButton = ({ id, text }) => (_jsx("button", { "data-modal-target": id, "data-modal-hide": id, type: "button", onClickCapture: (event) => {
        stopFlowbite(event);
        hideModal(id);
    }, children: text }));
export const ToggleModalButton = ({ id, text }) => (_jsx("button", { "data-modal-target": id, "data-modal-toggle": id, type: "button", onClickCapture: (event) => {
        stopFlowbite(event);
        toggleModal(id);
    }, children: text }));
export const ModalComponent = ({ title, content, contentData, id, onClickClose, hideClose, }) => {
    const open = useSyncExternalStore((listener) => modals.subscribe(id, listener), () => modals.isOpen(id), () => false);
    return (_jsxs(DialogPrimitive.Root, { open: open, onOpenChange: (next) => {
            if (next)
                showModal(id);
            else
                hideModal(id);
        }, children: [_jsx(DialogPrimitive.Portal, { children: _jsx(DialogPrimitive.Overlay, { "data-slot": "dialog-overlay", className: "fixed inset-0 z-[45] bg-gray-900/50" }) }), _jsx(DialogPrimitive.Content, { forceMount: true, id: id, "aria-describedby": undefined, "aria-hidden": !open, "data-slot": "dialog-content", className: open
                    ? 'fixed inset-0 z-[46] flex items-center justify-center bg-transparent p-2 outline-none sm:p-4'
                    : 'hidden', onClick: (event) => {
                    if (event.target === event.currentTarget)
                        hideModal(id);
                }, children: _jsxs("div", { className: "relative w-full max-w-sm rounded-lg bg-white text-gray-900 shadow dark:bg-gray-700 dark:text-white", children: [_jsxs("div", { className: "flex items-center justify-between rounded-t border-b p-4 md:p-5 dark:border-gray-600", children: [_jsx(DialogPrimitive.Title, { className: "text-lg font-semibold text-gray-900 sm:text-xl dark:text-white", children: title }), !hideClose ? (_jsxs("button", { type: "button", className: "ms-auto inline-flex h-8 w-8 items-center justify-center rounded-lg bg-transparent text-sm text-gray-400 hover:bg-gray-200 hover:text-gray-900 dark:hover:bg-gray-600 dark:hover:text-white", "data-modal-hide": id, "data-modal-target": id, onClickCapture: (event) => {
                                        stopFlowbite(event);
                                        hideModal(id, onClickClose);
                                    }, children: [_jsx("svg", { className: "h-3 w-3", "aria-hidden": "true", xmlns: "http://www.w3.org/2000/svg", fill: "none", viewBox: "0 0 14 14", children: _jsx("path", { stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "m1 1 6 6m0 0 6 6M7 7l6-6M7 7l-6 6" }) }), _jsx("span", { className: "sr-only", children: "Close modal" })] })) : null] }), content(contentData)] }) })] }));
};
export const Modal = {
    get: getModal,
    showModal,
    hideModal,
    toggleModal,
    ShowButton: ShowModalButton,
    HideButton: HideModalButton,
    ToggleButton: ToggleModalButton,
    Component: ModalComponent,
};
