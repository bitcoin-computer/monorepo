import { type DecodeFailureKind } from './common/transition';
/** Wallet pages set this to false. Object and module ids then render as text. */
export declare const ObjectLinks: import("react").Context<boolean>;
export declare function OutputsComponent({ rpcTxnData, txn, }: {
    rpcTxnData: any;
    txn: string | undefined;
}): import("react").JSX.Element;
export declare const outputsComponent: typeof OutputsComponent;
export declare const inputsComponent: ({ rpcTxnData, checkForSpentInput, }: {
    rpcTxnData: any;
    checkForSpentInput: boolean;
}) => import("react").JSX.Element;
export declare function TransitionUnavailable({ kind, error, txn, }: {
    kind: DecodeFailureKind;
    error?: string;
    txn?: string;
}): import("react").JSX.Element;
export declare const transitionComponent: ({ transition }: {
    transition: any;
}) => import("react").JSX.Element;
export declare function TransactionComponent(): import("react").JSX.Element;
export declare const Transaction: {
    Component: typeof TransactionComponent;
};
