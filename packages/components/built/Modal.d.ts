import { type ReactNode } from 'react';
export type ModalHandle = {
    show: () => void;
    hide: () => void;
    toggle: () => void;
};
export declare const getModal: (id: string) => ModalHandle;
export declare const showModal: (id: string) => void;
export declare const hideModal: (id: string, onClickClose?: () => void) => void;
export declare const toggleModal: (id: string) => void;
export declare const ShowModalButton: ({ id, text }: {
    id: string;
    text: ReactNode;
}) => import("react").JSX.Element;
export declare const HideModalButton: ({ id, text }: {
    id: string;
    text: ReactNode;
}) => import("react").JSX.Element;
export declare const ToggleModalButton: ({ id, text }: {
    id: string;
    text: ReactNode;
}) => import("react").JSX.Element;
export declare const ModalComponent: ({ title, content, contentData, id, onClickClose, hideClose, }: {
    title: string;
    content: any;
    id: string;
    contentData?: any;
    onClickClose?: () => void;
    hideClose?: boolean;
}) => import("react").JSX.Element;
export declare const Modal: {
    get: (id: string) => ModalHandle;
    showModal: (id: string) => void;
    hideModal: (id: string, onClickClose?: () => void) => void;
    toggleModal: (id: string) => void;
    ShowButton: ({ id, text }: {
        id: string;
        text: ReactNode;
    }) => import("react").JSX.Element;
    HideButton: ({ id, text }: {
        id: string;
        text: ReactNode;
    }) => import("react").JSX.Element;
    ToggleButton: ({ id, text }: {
        id: string;
        text: ReactNode;
    }) => import("react").JSX.Element;
    Component: ({ title, content, contentData, id, onClickClose, hideClose, }: {
        title: string;
        content: any;
        id: string;
        contentData?: any;
        onClickClose?: () => void;
        hideClose?: boolean;
    }) => import("react").JSX.Element;
};
