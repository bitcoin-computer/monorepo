export type PreSignEffect = {
    res?: unknown;
    env?: unknown;
};
export declare function formatEffect(value: unknown): string;
/** A plain copy postMessage can send. A smart object and a bigint cannot travel as-is. */
export declare function plainJson(value: unknown): unknown;
/**
 * The app's pre-sign view of encode's effect. Revisions inside the effect
 * belong to the unsigned transaction. After signing, use the signed tx's outRevs.
 */
export declare function PreSignView({ effect, note }: {
    effect: PreSignEffect;
    note?: string;
}): import("react").JSX.Element;
