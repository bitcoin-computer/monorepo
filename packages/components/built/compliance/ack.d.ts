/** Per-origin local acknowledgement. A text change bumps ATTESTATION_VERSION and re-prompts. */
export declare const ACK_STORAGE_KEY = "bc.residency.ack";
export type Ack = {
    version: string;
    timestamp: string;
};
type AckStore = Pick<Storage, 'getItem' | 'setItem'>;
export declare function readAck(storage?: Pick<Storage, 'getItem'>): Ack | null;
export declare function writeAck(ack: Ack, storage?: AckStore): void;
export declare function hasCurrentAck(ack: Ack | null, version?: string): boolean;
export {};
