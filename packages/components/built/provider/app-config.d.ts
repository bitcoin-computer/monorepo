/**
 * Same behavior as ../../app-config.mjs. The container mounts that file by
 * itself, so the browser copy cannot import it. test/app-config.test.ts
 * checks the two copies still match.
 */
export declare const APP_CONFIG_KEYS: readonly ["WALLET_ORIGIN", "DEX_ORIGIN", "EXPLORER_ORIGIN", "MARKET_ORIGIN", "NODE_URL", "USER_CONTENT_ORIGIN", "FRAME_ANCESTORS", "CHAIN", "NETWORK"];
export type AppConfig = Record<(typeof APP_CONFIG_KEYS)[number], string>;
export declare function configFromEnv(env?: Record<string, string | undefined>): AppConfig;
export declare function publicAppConfigScript(config: Record<string, string>): string;
type RuntimeConfig = Partial<AppConfig>;
export declare function readAppConfig(runtime?: RuntimeConfig): AppConfig;
export {};
