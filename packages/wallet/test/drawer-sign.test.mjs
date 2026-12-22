// Not part of CI. Needs Chrome, a wallet production build (`npm run build:prod`
// in packages/wallet, not the repo-root build), and a node at 127.0.0.1:1031.
// Production builds ask for the residency attestation. This test confirms it.
// Do not set VITE_ATTESTATION=false.
//
//   node --experimental-strip-types --test test/drawer-sign.test.mjs

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { networks } from '@bitcoin-computer/nakamotojs'
import { txHexToPsbt } from '../../components/src/provider/psbt.ts'
import { signerFromMnemonic } from '../src/provider/sign.ts'

const packageDir = fileURLToPath(new URL('..', import.meta.url))
const walletPort = 18041
const parentPort = 18042
const nodeUrl = 'http://127.0.0.1:1031'
const walletOrigin = `http://127.0.0.1:${walletPort}`
const parentOrigin = `http://127.0.0.1:${parentPort}`
const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const PASSWORD = 'drawer-test-password'

function listen(server) {
  return new Promise((resolve) => {
    server.listen(parentPort, '127.0.0.1', () => resolve())
  })
}

// The wallet page and the drawer iframe do not share storage, so each one asks.
async function confirmResidency(target) {
  await target.waitForFunction(() => {
    const text = document.body?.innerText || ''
    return (
      text.includes('I confirm') ||
      text.includes('Restore a wallet') ||
      text.includes('Create a wallet') ||
      !!document.querySelector('input[type=password]')
    )
  })
  await target.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find(
      (el) => (el.textContent || '').trim() === 'I confirm',
    )
    if (button) button.click()
  })
}

describe('drawer signPsbt', () => {
  let browser
  let child
  let parent
  let psbt = ''
  let address = ''
  let build = null
  let signInputs = [0]

  before(async () => {
    let puppeteer
    try {
      puppeteer = await import('puppeteer')
    } catch {
      return
    }
    const executable = puppeteer.executablePath()
    if (!existsSync(executable)) return
    if (!existsSync(path.join(packageDir, 'dist', 'frame.html'))) return
    try {
      const ping = await fetch(nodeUrl)
      if (!ping.ok && ping.status !== 404) return
    } catch {
      return
    }
    const { Computer, Contract } = await import('@bitcoin-computer/lib')
    const signer = signerFromMnemonic(PHRASE, 'LTC', 'regtest')
    address = signer.address
    const network = networks.getNetwork('LTC', 'regtest')
    const publicKey = signer.publicKey.toString('hex')
    class Box extends Contract {
      constructor() {
        super({ n: 1 })
      }
    }
    const exp = `${Box} new Box()`
    const computer = new Computer({
      address,
      publicKey,
      chain: 'LTC',
      network: 'regtest',
      url: nodeUrl,
    })
    await computer.faucet(100000, address)
    const { tx } = await computer.encode({ exp, fund: true, sign: false })
    if (!tx) throw new Error('Encode did not return a transaction.')
    psbt = txHexToPsbt(tx.toHex(), network)
    signInputs = []
    for (let index = 0; index < tx.ins.length; index += 1) {
      const hash = Buffer.from(tx.ins[index].hash)
      if (hash.length === 32 && hash.every((byte) => byte === 0)) continue
      signInputs.push(index)
    }
    if (signInputs.length === 0) throw new Error('The encoded transaction has no input to sign.')
    build = { exp, fund: true, address, publicKey, chain: 'LTC', network: 'regtest', url: nodeUrl }

    child = spawn(
      process.execPath,
      ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'serve.mjs'],
      {
        cwd: packageDir,
        env: {
          ...process.env,
          WALLET_PORT: String(walletPort),
          WALLET_ORIGIN: walletOrigin,
          NODE_URL: nodeUrl,
          CHAIN: 'LTC',
          NETWORK: 'regtest',
          FRAME_ANCESTORS: parentOrigin,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('wallet serve did not start')), 10000)
      child.stdout.on('data', (chunk) => {
        if (String(chunk).includes('listening')) {
          clearTimeout(timer)
          resolve()
        }
      })
      child.on('exit', (code) => {
        clearTimeout(timer)
        reject(new Error(`wallet serve exited ${code}`))
      })
    })

    const pageHtml = `<!doctype html><body><script>
      const wallet = ${JSON.stringify(walletOrigin)}
      const psbt = ${JSON.stringify(psbt)}
      const address = ${JSON.stringify(address)}
      const build = ${JSON.stringify(build)}
      const signInputs = ${JSON.stringify(signInputs)}
      const iframe = document.createElement('iframe')
      iframe.title = 'Wallet'
      iframe.src = wallet + '/drawer'
      document.body.appendChild(iframe)
      window.result = new Promise((resolve) => {
        window.addEventListener('message', (event) => {
          if (event.origin !== wallet || event.source !== iframe.contentWindow) return
          const data = event.data
          if (!data || data.channel !== 'bc-wallet-provider') return
          if (data.ready === true) {
            iframe.contentWindow.postMessage({
              channel: 'bc-wallet-provider',
              id: 'sign-1',
              method: 'signPsbt',
              params: { psbt, signInputs: { [address]: signInputs }, broadcast: false, build },
            }, wallet)
            return
          }
          if (data.id === 'sign-1') resolve(data)
        })
      })
    </script></body>`
    parent = createServer((_req, res) => {
      res.setHeader('content-type', 'text/html; charset=utf-8')
      res.end(pageHtml)
    })
    await listen(parent)
    browser = await puppeteer.launch({ headless: true, executablePath: executable })
  })

  after(async () => {
    if (browser) await browser.close()
    if (child) child.kill()
    if (parent) await new Promise((resolve) => parent.close(resolve))
  })

  it('frames /frame.html from the key page and signs through the drawer', async (t) => {
    if (!browser) {
      t.skip('Chrome, puppeteer, the wallet build, or the node at 127.0.0.1:1031 is missing')
      return
    }
    const page = await browser.newPage()
    page.setDefaultTimeout(20000)
    await page.goto(walletOrigin, { waitUntil: 'networkidle0' })
    await confirmResidency(page)
    await page.waitForFunction(() =>
      [...document.querySelectorAll('button')].some((el) =>
        (el.textContent || '').includes('Restore a wallet'),
      ),
    )
    const buttons = await page.$$('button')
    for (const button of buttons) {
      const text = await page.evaluate((el) => el.textContent, button)
      if (text && text.includes('Restore a wallet')) {
        await button.click()
        break
      }
    }
    await page.waitForSelector('textarea')
    await page.type('textarea', PHRASE)
    const fields = await page.$$('input[type=password]')
    assert.equal(fields.length >= 2, true)
    await fields[0].type(PASSWORD)
    await fields[1].type(PASSWORD)
    await page.click('button[type=submit]')
    await page.waitForFunction(() => document.body.innerText.includes('Send') || document.body.innerText.includes('Balance'))

    await page.goto(parentOrigin, { waitUntil: 'networkidle0' })
    const drawer = await waitForFrame(page, '/drawer')
    await confirmResidency(drawer)
    await drawer.waitForSelector('input[type=password]')
    await drawer.type('input[type=password]', PASSWORD)
    await drawer.click('button[type=submit]')
    const builder = await waitForFrame(page, '/frame.html')
    assert.equal(builder.url().includes('/frame.html'), true)
    await drawer.waitForSelector('[data-testid=confirmation-card]')
    const effectText = await drawer.$eval('[data-testid=pre-sign-effect]', (el) => el.textContent || '')
    assert.match(effectText, /Effect from the transaction builder/)
    const confirm = await drawer.waitForSelector('button')
    const clicked = await drawer.evaluate(() => {
      const button = [...document.querySelectorAll('button')].find((el) => el.textContent === 'Confirm')
      if (!button) return false
      button.click()
      return true
    })
    assert.equal(clicked, true)
    void confirm
    const result = await page.evaluate(() => window.result)
    assert.equal(typeof result.result?.psbt, 'string')
    assert.equal(result.error, undefined)
    await page.close()
  })
})

async function waitForFrame(page, part) {
  const started = Date.now()
  while (Date.now() - started < 20000) {
    const frame = page.frames().find((item) => item.url().includes(part))
    if (frame) return frame
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  const urls = page.frames().map((item) => item.url()).join(' | ')
  let text = ''
  const drawer = page.frames().find((item) => item.url().includes('/drawer'))
  if (drawer) {
    text = await drawer.evaluate(() => {
      const frames = [...document.querySelectorAll('iframe')].map((el) => el.getAttribute('src'))
      return `${document.body.innerText}\niframes: ${frames.join(', ')}`
    })
  }
  throw new Error(`Timed out waiting for ${part}. frames: ${urls}. drawer: ${text}`)
}
