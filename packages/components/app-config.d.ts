export const APP_CONFIG_KEYS: string[]

export function configFromEnv(
  env?: Record<string, string | undefined>,
): Record<string, string>

export function publicAppConfigScript(config: Record<string, string>): string
