import { type ReactNode } from 'react';
export declare function ResidencyGate({ geoblock, attestation, children, resolveBlocked, }: {
    geoblock: boolean;
    attestation: boolean;
    children: ReactNode;
    resolveBlocked?: () => Promise<boolean>;
}): string | number | boolean | import("react").JSX.Element | Iterable<ReactNode> | null | undefined;
