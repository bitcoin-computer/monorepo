/** WebAuthn PRF on this origin. The PRF output is key material and is not stored. */

export type PasskeyRegistration = {
  credentialId: Uint8Array
  prf: Uint8Array
}

export type PasskeyClient = {
  supported(): Promise<boolean>
  register(rpId: string, salt: Uint8Array): Promise<PasskeyRegistration>
  authenticate(rpId: string, credentialId: Uint8Array, salt: Uint8Array): Promise<Uint8Array>
}

type PrfResults = {
  prf?: { results?: { first?: ArrayBuffer } }
}

function prfSecret(credential: PublicKeyCredential): Uint8Array {
  const results = credential.getClientExtensionResults() as PrfResults
  const first = results.prf?.results?.first
  if (!first || first.byteLength !== 32) throw new Error('Could not create the passkey')
  return new Uint8Array(first)
}

function creationOptions(rpId: string, salt: Uint8Array): PublicKeyCredentialCreationOptions {
  return {
    rp: { id: rpId, name: 'Bitcoin Computer Wallet' },
    user: {
      id: crypto.getRandomValues(new Uint8Array(16)),
      name: 'wallet',
      displayName: 'Bitcoin Computer Wallet',
    },
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    pubKeyCredParams: [
      { type: 'public-key', alg: -7 },
      { type: 'public-key', alg: -257 },
    ],
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
    timeout: 60_000,
    extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
  }
}

function requestOptions(
  rpId: string,
  credentialId: Uint8Array,
  salt: Uint8Array,
): PublicKeyCredentialRequestOptions {
  return {
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    rpId,
    allowCredentials: [{ type: 'public-key', id: credentialId as BufferSource }],
    userVerification: 'required',
    timeout: 60_000,
    extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
  }
}

export function browserPasskey(): PasskeyClient {
  return {
    async supported() {
      const creds = globalThis.PublicKeyCredential as
        | {
            getClientCapabilities?: () => Promise<{ prf?: boolean; 'extension:prf'?: boolean }>
          }
        | undefined
      if (!creds || typeof creds.getClientCapabilities !== 'function') return false
      try {
        const caps = await creds.getClientCapabilities()
        return caps['extension:prf'] === true || caps.prf === true
      } catch {
        return false
      }
    },
    async register(rpId, salt) {
      if (!navigator.credentials) throw new Error('Could not create the passkey')
      const credential = (await navigator.credentials.create({
        publicKey: creationOptions(rpId, salt),
      })) as PublicKeyCredential | null
      if (!credential) throw new Error('Could not create the passkey')
      const credentialId = new Uint8Array(credential.rawId)
      const first = (credential.getClientExtensionResults() as PrfResults).prf?.results?.first
      const prf = first ? prfSecret(credential) : await this.authenticate(rpId, credentialId, salt)
      return { credentialId, prf }
    },
    async authenticate(rpId, credentialId, salt) {
      if (!navigator.credentials) throw new Error('Could not create the passkey')
      const credential = (await navigator.credentials.get({
        publicKey: requestOptions(rpId, credentialId, salt),
      })) as PublicKeyCredential | null
      if (!credential) throw new Error('Could not create the passkey')
      return prfSecret(credential)
    },
  }
}

export async function passkeySupported(): Promise<boolean> {
  return browserPasskey().supported()
}
