export declare class MissingSignatureError extends BitcoinComputerError {
  readonly outputs: string[]
  constructor(outputs: string[])
}
