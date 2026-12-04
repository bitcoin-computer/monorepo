import {
  SCRYPT_PARAMS,
  UnlockError,
  VAULT_FIELDS,
  indexedDbStore,
  memoryStore,
  openComputer,
  openKeystore,
} from './keystore'
import { browserPasskey, type PasskeyClient } from './passkey'
import type { WalletConfig } from './wallet-env'

const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const REGTEST_ADDRESS = 'mmeJodQkoN5u1W2XGYkbY9bjGeEn3q5pvD'
const MAINNET_ADDRESS = 'Lf7gwuGBReq8V72N7h4wFu3KjEspvjN38m'
const PASSWORD = 'correct horse'

function cfg(network = 'regtest'): WalletConfig {
  return {
    chain: 'LTC',
    network,
    nodeUrl: 'http://127.0.0.1:1031',
    walletOrigin: 'https://wallet.bitcoincomputer.io',
    frameAncestors: 'https://dex.bitcoincomputer.io',
    connectSrc: '',
    dev: network !== 'mainnet',
  }
}

function fakePasskey(fail = false): PasskeyClient & { rpId: string } {
  const secret = crypto.getRandomValues(new Uint8Array(32))
  const id = crypto.getRandomValues(new Uint8Array(16))
  const client = {
    rpId: '',
    async supported() {
      return true
    },
    async register(rpId: string) {
      client.rpId = rpId
      return { credentialId: id.slice(), prf: secret.slice() }
    },
    async authenticate() {
      if (fail) throw new Error('NotAllowedError')
      return secret.slice()
    },
  }
  return client
}

function assertCipherOnly(stored: string) {
  expect(stored.includes(PHRASE)).toBe(false)
  for (const word of PHRASE.split(' ')) expect(stored.includes(`"${word}"`)).toBe(false)
  expect(stored.includes('BIP_39_KEY')).toBe(false)
}

describe('keystore', () => {
  it('derives the Litecoin key with nakamotojs and the in-tree helpers', () => {
    const regtest = openComputer(PHRASE, cfg('regtest'))
    expect(regtest.getPath()).toBe("m/44'/1'/0'")
    expect(regtest.getAddress()).toBe(REGTEST_ADDRESS)

    const mainnet = openComputer(PHRASE, cfg('mainnet'))
    expect(mainnet.getPath()).toBe("m/44'/2'/0'")
    expect(mainnet.getAddress()).toBe(MAINNET_ADDRESS)
    expect(mainnet.getPublicKey().startsWith('03')).toBe(true)
  })

  it('persists only ciphertext and non-secret metadata', async () => {
    const store = memoryStore()
    const keystore = openKeystore(cfg(), store)
    await keystore.createWithPassword(PHRASE, PASSWORD)
    keystore.lock()
    const record = await store.read()
    expect(record).toBeTruthy()
    for (const key of Object.keys(record ?? {})) expect(VAULT_FIELDS).toContain(key)
    expect(record?.kdf).toBe('scrypt')
    expect(record?.kdfParams).toEqual(SCRYPT_PARAMS)
    expect(record?.salt.length).toBeGreaterThan(0)
    expect(record?.ciphertext.length).toBeGreaterThan(0)
    expect(record?.address).toBe(REGTEST_ADDRESS)
    expect(record?.publicKey.startsWith('02') || record?.publicKey.startsWith('03')).toBe(true)
    assertCipherOnly(JSON.stringify(record))
    expect(localStorage.getItem('BIP_39_KEY')).toBeNull()
  })

  it('stores no mnemonic before unlock', async () => {
    const store = memoryStore()
    const created = openKeystore(cfg(), store)
    await created.createWithPassword(PHRASE, PASSWORD)
    created.lock()
    const locked = openKeystore(cfg(), store)
    expect(locked.current()).toBeNull()
    assertCipherOnly(JSON.stringify(await locked.read()))
    const session = await locked.unlockWithPassword(PASSWORD)
    expect(session.computer.getMnemonic()).toBe(PHRASE)
    expect(session.address).toBe(REGTEST_ADDRESS)
  })

  it('does not reveal the seed when the password is wrong', async () => {
    const keystore = openKeystore(cfg(), memoryStore())
    await keystore.createWithPassword(PHRASE, PASSWORD)
    keystore.lock()
    await expect(keystore.unlockWithPassword('wrong-password')).rejects.toBeInstanceOf(UnlockError)
    expect(keystore.current()).toBeNull()
    assertCipherOnly(JSON.stringify(await keystore.read()))
  })

  it('lock drops in-memory keys', async () => {
    const keystore = openKeystore(cfg(), memoryStore())
    const session = await keystore.createWithPassword(PHRASE, PASSWORD)
    expect(session.computer.getMnemonic()).toBe(PHRASE)
    keystore.lock()
    expect(keystore.current()).toBeNull()
  })

  it('unlocks with a passkey and keeps the relying party on the wallet host', async () => {
    const passkeys = fakePasskey()
    const store = memoryStore()
    const keystore = openKeystore(cfg(), store, passkeys)
    await keystore.createWithPasskey(PHRASE, PASSWORD)
    expect(passkeys.rpId).toBe('wallet.bitcoincomputer.io')
    keystore.lock()
    const record = await store.read()
    expect(record?.kdf).toBe('scrypt')
    expect(record?.credentialId).toBeTruthy()
    expect(record?.passkeyCiphertext).toBeTruthy()
    for (const key of Object.keys(record ?? {})) expect(VAULT_FIELDS).toContain(key)
    assertCipherOnly(JSON.stringify(record))
    const session = await keystore.unlockWithPasskey()
    expect(session.address).toBe(REGTEST_ADDRESS)
    expect(session.computer.getMnemonic()).toBe(PHRASE)
  })

  it('unlocks a passkey vault with the password', async () => {
    const store = memoryStore()
    const keystore = openKeystore(cfg(), store, fakePasskey())
    await keystore.createWithPasskey(PHRASE, PASSWORD)
    keystore.lock()
    const session = await keystore.unlockWithPassword(PASSWORD)
    expect(session.address).toBe(REGTEST_ADDRESS)
    expect(session.computer.getMnemonic()).toBe(PHRASE)
    assertCipherOnly(JSON.stringify(await store.read()))
  })

  it('does not reveal the seed when the passkey fails', async () => {
    const store = memoryStore()
    const keystore = openKeystore(cfg(), store, fakePasskey())
    await keystore.createWithPasskey(PHRASE, PASSWORD)
    keystore.lock()
    const failing = openKeystore(cfg(), store, fakePasskey(true))
    await expect(failing.unlockWithPasskey()).rejects.toBeInstanceOf(UnlockError)
    expect(failing.current()).toBeNull()
    const session = await failing.unlockWithPassword(PASSWORD)
    expect(session.computer.getMnemonic()).toBe(PHRASE)
    expect(session.address).toBe(REGTEST_ADDRESS)
    assertCipherOnly(JSON.stringify(await store.read()))
  })

  it('forgets the device vault and restores the known phrase', async () => {
    const store = memoryStore()
    const keystore = openKeystore(cfg(), store, fakePasskey())
    await keystore.createWithPasskey(PHRASE, PASSWORD)
    await keystore.forget()
    expect(keystore.current()).toBeNull()
    expect(await store.read()).toBeUndefined()
    const restored = await keystore.createWithPassword(PHRASE, PASSWORD)
    expect(restored.address).toBe(REGTEST_ADDRESS)
    expect(restored.computer.getMnemonic()).toBe(PHRASE)
  })

  it('writes the same record to IndexedDB', async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase('bc-wallet')
      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
    })
    const keystore = openKeystore(cfg(), indexedDbStore())
    await keystore.createWithPassword(PHRASE, PASSWORD)
    keystore.lock()
    const fresh = openKeystore(cfg(), indexedDbStore())
    expect(fresh.current()).toBeNull()
    const record = await fresh.read()
    expect(record?.address).toBe(REGTEST_ADDRESS)
    assertCipherOnly(JSON.stringify(record))
    expect((await fresh.unlockWithPassword(PASSWORD)).address).toBe(REGTEST_ADDRESS)
    await fresh.forget()
    expect(await indexedDbStore().read()).toBeUndefined()
  })

  it('refuses a password shorter than 8 characters', async () => {
    const store = memoryStore()
    const keystore = openKeystore(cfg(), store)
    await expect(keystore.createWithPassword(PHRASE, 'short')).rejects.toThrow(
      'Use at least 8 characters.',
    )
    expect(keystore.current()).toBeNull()
    expect(await store.read()).toBeUndefined()
  })

  it('does not let a second tab replace the wallet', async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase('bc-wallet')
      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
    })
    const tab1 = openKeystore(cfg(), indexedDbStore())
    const tab2 = openKeystore(cfg(), indexedDbStore())
    const results = await Promise.allSettled([
      tab1.createWithPassword(PHRASE, 'password-one'),
      tab2.createWithPassword(PHRASE, 'password-two'),
    ])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((result) => result.status === 'rejected')
    expect(rejected?.status).toBe('rejected')
    if (rejected?.status === 'rejected') {
      expect(rejected.reason).toBeInstanceOf(Error)
      expect((rejected.reason as Error).message).toContain('A wallet already exists')
    }
    const winner = tab1.current() ? tab1 : tab2
    const loser = winner === tab1 ? tab2 : tab1
    expect(winner.current()?.address).toBe(REGTEST_ADDRESS)
    expect(loser.current()).toBeNull()
    const password = winner === tab1 ? 'password-one' : 'password-two'
    const other = winner === tab1 ? 'password-two' : 'password-one'
    const reader = openKeystore(cfg(), indexedDbStore())
    expect((await reader.unlockWithPassword(password)).address).toBe(REGTEST_ADDRESS)
    reader.lock()
    await expect(reader.unlockWithPassword(other)).rejects.toBeInstanceOf(UnlockError)
  })

  it('unlocks in two tabs without sharing lock state', async () => {
    const store = memoryStore()
    const created = openKeystore(cfg(), store)
    await created.createWithPassword(PHRASE, PASSWORD)
    created.lock()
    const tab1 = openKeystore(cfg(), store)
    const tab2 = openKeystore(cfg(), store)
    await tab1.unlockWithPassword(PASSWORD)
    await tab2.unlockWithPassword(PASSWORD)
    tab1.lock()
    expect(tab1.current()).toBeNull()
    expect(tab2.current()?.address).toBe(REGTEST_ADDRESS)
  })

  it('saves a passkey when create() returns no PRF result', async () => {
    const secret = new Uint8Array(32).fill(3)
    vi.stubGlobal('navigator', {
      credentials: {
        create: async () => ({
          rawId: new Uint8Array(16).buffer,
          getClientExtensionResults: () => ({ prf: { enabled: true } }),
        }),
        get: async () => ({
          rawId: new Uint8Array(16).buffer,
          getClientExtensionResults: () => ({ prf: { results: { first: secret.buffer } } }),
        }),
      },
    })
    const store = memoryStore()
    const keystore = openKeystore(cfg(), store, browserPasskey())
    const session = await keystore.createWithPasskey(PHRASE, PASSWORD, {
      N: 2 ** 10,
      r: 8,
      p: 1,
      dkLen: 32,
    })
    expect(session.address).toBe(REGTEST_ADDRESS)
    expect((await store.read())?.credentialId).toBeTruthy()
    vi.unstubAllGlobals()
  })

  it('refuses a wallet saved for a different network', async () => {
    const store = memoryStore()
    await openKeystore(cfg('regtest'), store).createWithPassword(PHRASE, PASSWORD)
    const mainnet = openKeystore(cfg('mainnet'), store)
    await expect(mainnet.unlockWithPassword(PASSWORD)).rejects.toThrow(
      'This wallet is LTC regtest. This page is LTC mainnet.',
    )
    expect(mainnet.current()).toBeNull()
  })
})
