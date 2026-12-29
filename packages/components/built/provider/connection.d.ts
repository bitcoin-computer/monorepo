/** Public connection for this app origin. The key and the mnemonic are not stored. */
export declare const CONNECTION_KEY = "bc-wallet-connection";
export type StoredConnection = {
    address: string;
    publicKey: string;
};
export declare function readStoredConnection(chain: string, network: string, storage?: Storage): StoredConnection | undefined;
export declare function writeStoredConnection(connection: StoredConnection, chain: string, network: string, storage?: Storage): void;
export declare function clearStoredConnection(storage?: Storage): void;
/** A missing app connection matches anything. A vault that is gone or different does not. */
export declare function connectionsMatch(current: StoredConnection | undefined, account: StoredConnection | null): boolean;
export declare function connectionFrom(value: unknown, chain: string, network: string): StoredConnection | undefined;
