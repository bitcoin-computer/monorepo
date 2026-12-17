import type { AppConfig } from './app-config';
export declare function txIdFromBroadcastBody(body: unknown): string;
/** The app broadcasts. The node returns the transaction id as JSON. */
export declare function broadcastTx(config: AppConfig, hex: string): Promise<string>;
