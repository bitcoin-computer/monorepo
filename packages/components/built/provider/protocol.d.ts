/** Origin-checked provider messages. Shaped like Sats Connect signPsbt. */
export declare const PROVIDER_CHANNEL = "bc-wallet-provider";
export declare const DRAWER_PATH = "/drawer";
export declare const DECLINED = "The request was declined.";
export declare const CLOSED = "The wallet was closed.";
export type EffectView = {
    res?: unknown;
    env?: unknown;
};
/** Public watch-only encode. The frame may run this. Keys never belong here. */
export type EncodeBuild = {
    exp: string;
    env?: Record<string, string>;
    mod?: string;
    fund?: boolean;
    address: string;
    publicKey?: string;
    chain: string;
    network: string;
    url: string;
};
export type SignPsbtParams = {
    /** Base64 PSBT. */
    psbt: string;
    /** Address to the input indexes that address should sign. */
    signInputs: Record<string, number[]>;
    /** Default false. The app broadcasts the signed transaction. */
    broadcast?: boolean;
    /** Caller's view of the effect. The wallet shows its own inputs, outputs, and fee. */
    effect?: EffectView;
    /** When set, the sandboxed frame encodes this and the unsigned transaction must match the PSBT. */
    build?: EncodeBuild;
};
export type AddressResult = {
    address: string;
    publicKey: string;
};
export type SignPsbtResult = {
    psbt: string;
    txid?: string;
};
export type ProviderMethod = 'getAddresses' | 'signPsbt' | 'disconnect' | 'close' | 'checkConnection';
export type ProviderRequest = {
    channel: typeof PROVIDER_CHANNEL;
    id: string;
    method: ProviderMethod;
    params?: SignPsbtParams;
};
export type ProviderResponse = {
    channel: typeof PROVIDER_CHANNEL;
    id: string;
    result?: unknown;
    error?: {
        message: string;
    };
};
export declare function isRecord(value: unknown): value is Record<string, unknown>;
export declare function parseRequest(data: unknown): ProviderRequest | undefined;
export declare function parentOrigins(frameAncestors: string): string[];
export declare function originAllowed(origin: string, frameAncestors: string): boolean;
export declare function indexesForAddress(signInputs: Record<string, number[]> | undefined, address: string): number[] | undefined;
