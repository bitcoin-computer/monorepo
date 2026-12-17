import { Computer } from '@bitcoin-computer/lib'
import { getPath } from '@bitcoin-computer/nakamotojs'
import { scryptAsync } from '@noble/hashes/scrypt'
import { browserPasskey, type PasskeyClient } from './passkey'
import { relyingPartyId, type WalletConfig } from './wallet-env'

/** Interactive scrypt (RFC 7914): N = 2^15, r = 8, p = 3. */
export const SCRYPT_PARAMS = { N: 2 ** 15, r: 8, p: 3, dkLen: 32 } as const

export const MIN_PASSWORD_LENGTH = 8

export type ScryptParams = { N: number; r: number; p: number; dkLen: number }

export type VaultRecord = {
  v: 1
  kdf: 'scrypt'
  salt: string
  iv: string
  ciphertext: string
  kdfParams: ScryptParams
  address: string
  publicKey: string
  /** Set when the same mnemonic is also sealed with a passkey PRF. */
  credentialId?: string
  passkeySalt?: string
  passkeyIv?: string
  passkeyCiphertext?: string
  chain: string
  network: string
  path: string
}

export const VAULT_FIELDS = [
  'v',
  'kdf',
  'salt',
  'iv',
  'ciphertext',
  'kdfParams',
  'address',
  'publicKey',
  'credentialId',
  'passkeySalt',
  'passkeyIv',
  'passkeyCiphertext',
  'chain',
  'network',
  'path',
] as const

export type Session = {
  computer: Computer
  address: string
  publicKey: string
}

export class UnlockError extends Error {
  constructor() {
    super('Unlock failed')
    this.name = 'UnlockError'
  }
}

export interface VaultStore {
  read(): Promise<VaultRecord | undefined>
  write(record: VaultRecord): Promise<void>
  clear(): Promise<void>
}

const DB_NAME = 'bc-wallet'
const STORE_NAME = 'vault'
const RECORD_KEY = 'default'

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function importAes(raw: Uint8Array, usage: 'encrypt' | 'decrypt'): Promise<CryptoKey> {
  const copy = raw.slice()
  try {
    return await crypto.subtle.importKey('raw', copy, { name: 'AES-GCM' }, false, [usage])
  } finally {
    copy.fill(0)
    raw.fill(0)
  }
}

async function encryptSecret(
  keyBytes: Uint8Array,
  plaintext: string,
): Promise<{ iv: string; ciphertext: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encoded = new TextEncoder().encode(plaintext)
  try {
    const key = await importAes(keyBytes, 'encrypt')
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded)
    return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(cipher)) }
  } finally {
    encoded.fill(0)
  }
}

async function decryptSecret(
  keyBytes: Uint8Array,
  iv: string,
  ciphertext: string,
): Promise<string> {
  try {
    const key = await importAes(keyBytes, 'decrypt')
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(iv) as BufferSource },
      key,
      base64ToBytes(ciphertext) as BufferSource,
    )
    return new TextDecoder().decode(plain)
  } catch (error) {
    if (error instanceof UnlockError) throw error
    throw new UnlockError()
  }
}

async function scryptKey(
  password: string,
  salt: Uint8Array,
  params: ScryptParams,
): Promise<Uint8Array> {
  const passwordBytes = new TextEncoder().encode(password)
  try {
    return await scryptAsync(passwordBytes, salt, params)
  } finally {
    passwordBytes.fill(0)
  }
}

export function openComputer(mnemonic: string, config: WalletConfig): Computer {
  return new Computer({
    mnemonic,
    chain: config.chain,
    network: config.network,
    url: config.nodeUrl,
    path: getPath({ chain: config.chain, network: config.network }),
    mode: config.network === 'mainnet' ? 'prod' : 'dev',
  })
}

function sessionFrom(computer: Computer): Session {
  return {
    computer,
    address: computer.getAddress(),
    publicKey: computer.getPublicKey(),
  }
}

export function memoryStore(): VaultStore {
  let record: VaultRecord | undefined
  return {
    async read() {
      return record === undefined ? undefined : structuredClone(record)
    },
    async write(next) {
      if (record !== undefined) throw new Error('A wallet already exists on this origin')
      record = structuredClone(next)
    },
    async clear() {
      record = undefined
    },
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'))
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME))
        request.result.createObjectStore(STORE_NAME)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB failed'))
  })
}

export function indexedDbStore(): VaultStore {
  return {
    async read() {
      const db = await openDb()
      try {
        return await new Promise((resolve, reject) => {
          const request = db
            .transaction(STORE_NAME, 'readonly')
            .objectStore(STORE_NAME)
            .get(RECORD_KEY)
          request.onsuccess = () => resolve(request.result as VaultRecord | undefined)
          request.onerror = () => reject(request.error ?? new Error('IndexedDB failed'))
        })
      } finally {
        db.close()
      }
    },
    async write(record) {
      const db = await openDb()
      try {
        await new Promise<void>((resolve, reject) => {
          let settled = false
          const fail = (error: unknown) => {
            if (settled) return
            settled = true
            const name =
              error && typeof error === 'object' && 'name' in error ? String(error.name) : ''
            if (name === 'ConstraintError') {
              reject(new Error('A wallet already exists on this origin'))
              return
            }
            reject(error instanceof Error ? error : new Error('IndexedDB failed'))
          }
          const tx = db.transaction(STORE_NAME, 'readwrite')
          const request = tx.objectStore(STORE_NAME).add(record, RECORD_KEY)
          tx.oncomplete = () => {
            if (settled) return
            settled = true
            resolve()
          }
          tx.onerror = () => fail(request.error)
          tx.onabort = () => fail(request.error ?? new Error('IndexedDB failed'))
        })
      } finally {
        db.close()
      }
    },
    async clear() {
      const db = await openDb()
      try {
        await new Promise<void>((resolve, reject) => {
          const request = db
            .transaction(STORE_NAME, 'readwrite')
            .objectStore(STORE_NAME)
            .delete(RECORD_KEY)
          request.onsuccess = () => resolve()
          request.onerror = () => reject(request.error ?? new Error('IndexedDB failed'))
        })
      } finally {
        db.close()
      }
    },
  }
}

export type Keystore = {
  lock(): void
  current(): Session | null
  hasVault(): Promise<boolean>
  read(): Promise<VaultRecord | undefined>
  createWithPassword(mnemonic: string, password: string, params?: ScryptParams): Promise<Session>
  createWithPasskey(mnemonic: string, password: string, params?: ScryptParams): Promise<Session>
  unlockWithPassword(password: string): Promise<Session>
  unlockWithPasskey(): Promise<Session>
  forget(): Promise<void>
}

/** Same-origin notice that the stored wallet was forgotten, created, or restored. */
export const VAULT_CHANNEL = 'bc-wallet-vault'

function announceVaultChange(): void {
  if (typeof BroadcastChannel === 'undefined') return
  const channel = new BroadcastChannel(VAULT_CHANNEL)
  channel.postMessage('changed')
  channel.close()
}

export function openKeystore(
  config: WalletConfig,
  store: VaultStore = indexedDbStore(),
  passkeys: PasskeyClient = browserPasskey(),
): Keystore {
  let session: Session | null = null

  async function requireEmpty(): Promise<void> {
    if (await store.read()) throw new Error('A wallet already exists on this origin')
  }

  function remember(mnemonic: string, chain: string, network: string): Session {
    const computer = openComputer(mnemonic, { ...config, chain, network })
    session = sessionFrom(computer)
    return session
  }

  function assertConfiguredNetwork(record: VaultRecord): void {
    if (record.chain === config.chain && record.network === config.network) return
    throw new Error(
      `This wallet is ${record.chain} ${record.network}. This page is ${config.chain} ${config.network}.`,
    )
  }

  async function seal(
    mnemonic: string,
    password: string,
    params: ScryptParams,
    withPasskey: boolean,
  ): Promise<Session> {
    if (!password) throw new Error('Enter a password')
    if (password.length < MIN_PASSWORD_LENGTH) throw new Error('Use at least 8 characters.')
    await requireEmpty()
    const computer = openComputer(mnemonic, config)
    const salt = crypto.getRandomValues(new Uint8Array(16))
    const key = await scryptKey(password, salt, params)
    const sealed = await encryptSecret(key, mnemonic)
    const next = sessionFrom(computer)
    const record: VaultRecord = {
      v: 1,
      kdf: 'scrypt',
      salt: bytesToBase64(salt),
      iv: sealed.iv,
      ciphertext: sealed.ciphertext,
      kdfParams: { N: params.N, r: params.r, p: params.p, dkLen: params.dkLen },
      address: next.address,
      publicKey: next.publicKey,
      chain: config.chain,
      network: config.network,
      path: computer.getPath(),
    }
    if (withPasskey) {
      const passkeySalt = crypto.getRandomValues(new Uint8Array(32))
      const created = await passkeys.register(relyingPartyId(config.walletOrigin), passkeySalt)
      if (created.prf.byteLength !== 32) throw new Error('Could not create the passkey')
      const passkeySealed = await encryptSecret(created.prf, mnemonic)
      record.credentialId = bytesToBase64(created.credentialId)
      record.passkeySalt = bytesToBase64(passkeySalt)
      record.passkeyIv = passkeySealed.iv
      record.passkeyCiphertext = passkeySealed.ciphertext
    }
    await store.write(record)
    announceVaultChange()
    session = next
    return next
  }

  return {
    lock() {
      session = null
    },
    current() {
      return session
    },
    async hasVault() {
      return (await store.read()) !== undefined
    },
    read() {
      return store.read()
    },
    async forget() {
      session = null
      await store.clear()
      announceVaultChange()
    },
    async createWithPassword(mnemonic, password, params = SCRYPT_PARAMS) {
      return seal(mnemonic, password, params, false)
    },
    async createWithPasskey(mnemonic, password, params = SCRYPT_PARAMS) {
      return seal(mnemonic, password, params, true)
    },
    async unlockWithPassword(password) {
      const record = await store.read()
      if (!record?.kdfParams) throw new UnlockError()
      assertConfiguredNetwork(record)
      const key = await scryptKey(password, base64ToBytes(record.salt), record.kdfParams)
      const mnemonic = await decryptSecret(key, record.iv, record.ciphertext)
      try {
        const next = remember(mnemonic, record.chain, record.network)
        if (next.address !== record.address) {
          session = null
          throw new UnlockError()
        }
        return next
      } catch (error) {
        session = null
        if (error instanceof UnlockError) throw error
        throw new UnlockError()
      }
    },
    async unlockWithPasskey() {
      const record = await store.read()
      if (
        !record?.credentialId ||
        !record.passkeySalt ||
        !record.passkeyIv ||
        !record.passkeyCiphertext
      ) {
        throw new UnlockError()
      }
      assertConfiguredNetwork(record)
      let prf: Uint8Array
      try {
        prf = await passkeys.authenticate(
          relyingPartyId(config.walletOrigin),
          base64ToBytes(record.credentialId),
          base64ToBytes(record.passkeySalt),
        )
      } catch {
        session = null
        throw new UnlockError()
      }
      if (prf.byteLength !== 32) {
        prf.fill(0)
        session = null
        throw new UnlockError()
      }
      const mnemonic = await decryptSecret(prf, record.passkeyIv, record.passkeyCiphertext)
      try {
        const next = remember(mnemonic, record.chain, record.network)
        if (next.address !== record.address) {
          session = null
          throw new UnlockError()
        }
        return next
      } catch (error) {
        session = null
        if (error instanceof UnlockError) throw error
        throw new UnlockError()
      }
    },
  }
}
