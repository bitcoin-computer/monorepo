export type PreSignEffect = {
    res?: unknown;
    env?: unknown;
};
export declare function formatEffect(value: unknown): string;
/** A structured-clone copy. postMessage cannot send a smart object or a bigint. */
export declare function plainJson(value: unknown): unknown;
/**
 * The app's pre-sign view of encode's effect. Revisions inside the effect
 * belong to the unsigned transaction. After signing, use the signed tx's outRevs.
 */
export declare function PreSignView({ effect, note }: {
    effect: PreSignEffect;
    note?: string;
}): import("react").JSX.Element;
