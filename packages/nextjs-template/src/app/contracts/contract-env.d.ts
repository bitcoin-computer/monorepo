// The contracts here use the global `Contract`, which the lib sets when it is imported
// (`globalThis.Contract`). Their source is deployed as written (see scripts/lib.ts), so they
// cannot import it: a deployed module may import only other deployed modules.
import type { Contract as LibContract } from "@bitcoin-computer/lib";

declare global {
  const Contract: typeof LibContract;
}

export {};
