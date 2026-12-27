import { expect, test, type Page } from '@playwright/test'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { AbiCoder, Interface, Transaction, Wallet, getAddress, keccak256 } from 'ethers'
import { getCompiledTransactionMessageDecoder, getTransactionDecoder } from '@solana/kit'
import { buyAmounts, percentTotal } from '../src/order'
import { brief } from '../src/WalletMatrix'
import bs58 from 'bs58'

const password = 'test-only-' + randomBytes(12).toString('hex')
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
const form = (p: Page) => p.locator('dialog')
async function create(p: Page) {
  await click(p, 'Create vault')
  await form(p).locator('input[name=password]').fill(password)
  await form(p).locator('input[name=repeat]').fill(password)
  await form(p).getByRole('checkbox').check()
  await form(p).locator('button[type=submit]').click()
  await expect(p.locator('.workspace')).toBeVisible()
}
async function generate(p: Page, name = 'Test wallet', n = 1) {
  await click(p, 'Generate')
  await form(p).locator('[name=count]').fill(String(n))
  await form(p).locator('[name=name]').fill(name)
  await click(p, 'Generate wallets')
  await expect(form(p)).toHaveCount(0)
  await expect(p.locator('.labelWrap strong').first()).toContainText(name)
}
async function chain(p: Page, name: string) {
  await p.locator('.network').click()
  await form(p).getByRole('button', { name, exact: true }).click()
}
async function unlock(p: Page) {
  await form(p).locator('input[type=password]').fill(password)
  await form(p).locator('button[type=submit]').click()
  await expect(form(p)).toHaveCount(0)
}

test.beforeEach(async ({ page, context }) => {
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === 'http://127.0.0.1:4181' ? route.continue() : route.abort(),
  )
  await page.goto('/')
})

async function confirmTrade(p: Page, count: number) {
  const modal = form(p)
  await modal.getByRole('checkbox').check()
  await modal.getByRole('button', { name: /Sign & send/ }).click()
  await expect(modal).toContainText(`${count} / ${count} submitted`)
  await click(p, 'Close')
}

test('trade: multi-buy and sell by percentage, separate approval, verify all encoded amounts', async ({
  page: p,
  context,
}) => {
  const abi = AbiCoder.defaultAbiCoder()
  const word = (n: bigint) => abi.encode(['uint256'], [n])
  const dex = new Interface([
    'function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256,address[],address,uint256)',
    'function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256,uint256,address[],address,uint256)',
    'function approve(address,uint256)',
  ])
  const wrapped = getAddress('0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c')
  const router = getAddress('0x10ed43c718714eb63d5aa57b78b54704e256024e')
  const mint = getAddress('0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82')
  const txs: Transaction[] = []
  let allowed = 0n,
    leaked = false
  await context.route('https://bsc-rpc.publicnode.com/**', async (r) => {
    const raw = r.request().postData() || ''
    leaked ||= raw.includes(password)
    const { method, params, id } = JSON.parse(raw)
    let result: unknown = {
      eth_getBalance: '0xde0b6b3a7640000',
      eth_gasPrice: '0x3b9aca00',
      eth_estimateGas: '0x2dc6c',
      eth_getTransactionCount: '0x' + txs.length.toString(16),
      eth_chainId: '0x38',
    }[method as string]
    if (method === 'eth_call') {
      const data = params[0].data as string
      switch (data.slice(0, 10)) {
        case '0x313ce567':
          result = word(6n)
          break
        case '0x70a08231':
          result = word(123456789n)
          break
        case '0xdd62ed3e':
          result = word(allowed)
          break
        case '0xad5c4648':
          result = abi.encode(['address'], [wrapped])
          break
        case '0xd06ca61f':
          result = abi.encode(
            ['uint256[]'],
            [[BigInt('0x' + data.slice(10, 74)), allowed ? 50000000000000000n : 200000000n]],
          )
          break
        case '0x095ea7b3':
          result = word(1n)
          break
        default:
          result = '0x'
      }
    }
    if (method === 'eth_sendRawTransaction') {
      const tx = Transaction.from(params[0])
      txs.push(tx)
      result = keccak256(params[0])
      if (tx.to === mint) allowed = dex.decodeFunctionData('approve', tx.data)[1]
    }
    await r.fulfill({ json: { id, jsonrpc: '2.0', result }, headers: { 'access-control-allow-origin': '*' } })
  })
  await chain(p, 'BNB Chain')
  await create(p)
  await generate(p, 'Trader', 2)
  const sources = await p
    .locator('.walletRow a')
    .evaluateAll((nodes) => nodes.map((a) => a.getAttribute('title')))
  await p.locator('.walletRow .miniBuy').first().click()
  await click(p, 'CAKE')
  await click(p, '0.1')
  await click(p, 'Select page')
  const place = () => p.locator('.ticket .primary').click()
  await click(p, 'Split total')
  await p.getByLabel('Total budget').fill('0.100000000000000001')
  await expect(p.locator('.orderTotal')).toHaveText('0.100000000000000001 BNB')
  await place()
  await expect(form(p).locator('.reviewTotals')).toContainText('0.100000000000000001 BNB')
  await expect(form(p).locator('.reviewTotals')).toContainText('396 ERC-20')
  await expect(form(p).locator('.reviewRow').first()).toContainText('0.050000000000000001 BNB')
  await expect(form(p).locator('.reviewRow').last()).toContainText('0.05 BNB')
  await click(p, 'Back to edit')
  await click(p, 'Per wallet')
  await click(p, 'Fetch balances')
  await expect(p.locator('.holdings').first().locator('.assetNumber')).toHaveText('123.456789 CAKE')
  await p.locator('.ticket .sell').click()
  await click(p, '25%')
  await expect(p.locator('.orderTotal')).toContainText('61.728394')
  await p.locator('.ticket .buy').click()
  await place()
  await expect(form(p)).toContainText('Review trade')
  await expect(form(p).locator('.reviewRow')).toHaveCount(2)
  await expect(form(p)).toContainText('Minimum: 198 ERC-20')
  await click(p, 'Back to edit')
  expect(txs).toHaveLength(0)
  await place()
  await confirmTrade(p, 2)
  expect(txs).toHaveLength(2)
  for (const [i, tx] of txs.entries()) {
    expect(tx.from).toBe(sources[i])
    expect(tx.to).toBe(router)
    expect(tx.chainId).toBe(56n)
    expect(tx.value).toBe(100000000000000000n)
    const [min, path, to] = dex.decodeFunctionData(
      'swapExactETHForTokensSupportingFeeOnTransferTokens',
      tx.data,
    )
    expect(min).toBe(198000000n)
    expect([...path]).toEqual([wrapped, mint])
    expect(to).toBe(tx.from)
  }
  await p.locator('.tradeRow .miniSell').first().click()
  await expect(form(p)).toContainText('Review approvals')
  await expect(form(p)).toContainText('30.864197 ERC-20')
  await expect(form(p)).toContainText(router)
  expect(txs).toHaveLength(2)
  await confirmTrade(p, 1)
  expect(allowed).toBe(30864197n)
  expect(txs[2].to).toBe(mint)
  expect(dex.decodeFunctionData('approve', txs[2].data)[0]).toBe(router)
  await place()
  await expect(form(p)).toContainText('Minimum: 0.0495 BNB')
  await confirmTrade(p, 1)
  const [amount, min, path, to] = dex.decodeFunctionData(
    'swapExactTokensForETHSupportingFeeOnTransferTokens',
    txs[3].data,
  )
  expect(amount).toBe(30864197n)
  expect(min).toBe(49500000000000000n)
  expect([...path]).toEqual([mint, wrapped])
  expect(to).toBe(sources[0])
  expect(txs[3].value).toBe(0n)
  expect(leaked).toBe(false)
  await p.locator('nav').getByText('Activity').click()
  await expect(p.locator('.activityRow')).toHaveCount(4)
  await expect(p.locator('.activityRow .link').first()).toHaveAttribute(
    'href',
    `https://bscscan.com/tx/${txs[3].hash}`,
  )
})

for (const classic of [true, false])
  test(`trade: ${classic ? 'Raydium AMM v4' : 'Raydium CPMM'} buy, sell, reject wrong pool`, async ({
    page: p,
    context,
  }) => {
    const token = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
      mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      sol = 'So11111111111111111111111111111111111111112'
    const programId = classic
      ? '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8'
      : 'CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C'
    const pool = bs58.encode(randomBytes(32)),
      blockhash = bs58.encode(randomBytes(32))
    const poolData = randomBytes(classic ? 752 : 637)
    poolData.set(bs58.decode(sol), classic ? 400 : 168)
    poolData.set(bs58.decode(mint), classic ? 432 : 200)
    if (!classic) {
      poolData.set(bs58.decode(token), 232)
      poolData.set(bs58.decode(token), 264)
    }
    let user = '',
      wrong = true,
      sell = false
    const txs: Buffer[] = []
    const encoded = (buf: Buffer, owner = token) => ({ owner, data: [buf.toString('base64'), 'base64'] })
    const acc = (asset: string, amount: bigint) => {
      const buf = Buffer.alloc(165)
      buf.set(bs58.decode(asset))
      buf.set(bs58.decode(user), 32)
      buf.writeBigUInt64LE(amount, 64)
      return encoded(buf)
    }
    await context.route('https://api-v3.raydium.io/**', (r) =>
      r.fulfill({
        json: { data: { data: [{ id: pool, tvl: 1000, programId }] } },
        headers: { 'access-control-allow-origin': '*' },
      }),
    )
    await context.route('https://solana-rpc.publicnode.com/**', async (r) => {
      const { method, params, id } = r.request().postDataJSON()
      let result: unknown
      switch (method) {
        case 'getGenesisHash':
          result = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
          break
        case 'getMultipleAccounts':
          result = {
            value: params[0].map((key: string) => {
              if (key === mint)
                return { owner: token, data: { parsed: { type: 'mint', info: { decimals: 6 } } } }
              if (!user) user = key
              if (key === user) return { owner: '11111111111111111111111111111111', lamports: 2000000000 }
              return {
                owner: token,
                data: {
                  parsed: {
                    type: 'account',
                    info: { mint, owner: user, tokenAmount: { amount: '40000000' } },
                  },
                },
              }
            }),
          }
          break
        case 'getAccountInfo':
          result = {
            value:
              params[0] === pool
                ? encoded(poolData, wrong ? token : programId)
                : sell
                  ? acc(mint, 40000000n)
                  : null,
          }
          break
        case 'getLatestBlockhash':
          result = { value: { blockhash, lastValidBlockHeight: 200 } }
          break
        case 'getMinimumBalanceForRentExemption':
          result = 2039280
          break
        case 'getFeeForMessage':
          result = { value: 10000 }
          break
        case 'simulateTransaction':
          result = {
            value: {
              err: null,
              accounts: params[1].accounts ? [sell ? acc(sol, 50000000n) : acc(mint, 40000000n)] : null,
            },
          }
          break
        case 'sendTransaction': {
          const bytes = Buffer.from(params[0], 'base64')
          txs.push(bytes)
          result = bs58.encode(bytes.subarray(1, 65))
          break
        }
      }
      await r.fulfill({
        json: { id, jsonrpc: '2.0', result },
        headers: { 'access-control-allow-origin': '*' },
      })
    })
    await create(p)
    await generate(p)
    await click(p, 'Trade')
    await click(p, 'USDC')
    await click(p, '0.1')
    const place = () => p.locator('.ticket .primary').click()
    await place()
    await expect(p.getByRole('alert')).toContainText('Cannot verify the pool program')
    expect(txs).toHaveLength(0)
    wrong = false
    await place()
    await expect(form(p)).toContainText('Minimum 39.6 SPL')
    expect(txs).toHaveLength(0)
    await confirmTrade(p, 1)
    sell = true
    await p.locator('.ticket .sell').click()
    await click(p, '50%')
    await place()
    await expect(form(p)).toContainText('Sell · 20 SPL')
    await expect(form(p)).toContainText('Minimum 0.0495 SOL')
    await confirmTrade(p, 1)
    expect(txs).toHaveLength(2)
    for (const [i, raw] of txs.entries()) {
      const tx = getTransactionDecoder().decode(raw),
        msg = getCompiledTransactionMessageDecoder().decode(tx.messageBytes)
      expect(msg.staticAccounts[0]).toBe(user)
      expect(msg.staticAccounts).toContain(pool)
      expect(Object.values(tx.signatures).filter(Boolean)).toHaveLength(2)
      if (msg.version !== 0) throw Error('Expected a v0 transaction.')
      const swap = msg.instructions.find((ix) => msg.staticAccounts[ix.programAddressIndex] === programId)!
      const data = Buffer.from(swap.data!)
      expect(data[0]).toEqual(classic ? 16 : 143)
      expect(data.readBigUInt64LE(data.length - 16)).toBe(i ? 20000000n : 100000000n)
      expect(data.readBigUInt64LE(data.length - 8)).toBe(i ? 49500000n : 39600000n)
      expect(msg.instructions.at(-1)?.data?.[0]).toBe(9)
    }
  })

test('exact splits and percentage rounding in token base units', () => {
  expect(buyAmounts('0.5', 3, 9, true)).toEqual({
    amounts: ['0.166666667', '0.166666667', '0.166666666'],
    total: '0.5',
  })
  expect(buyAmounts('0.5', 3, 9, false).total).toBe('1.5')
  expect(() => buyAmounts('0.000000001', 2, 9, true)).toThrow()
  expect(percentTotal(['0.000003', '0.000003', '0'], '50', 6)).toBe('0.000002')
})

test('search without accents, select verified addresses, retain order when changing token', async ({
  page: p,
  context,
}) => {
  const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
  const asked: string[] = []
  await context.route('https://api.dexscreener.com/latest/dex/search**', async (r) => {
    asked.push(new URL(r.request().url()).searchParams.get('q')!)
    const entry = {
      chainId: 'solana',
      pairAddress: 'fake',
      dexId: 'raydium',
      baseToken: { address: mint, symbol: 'USDC' },
      quoteToken: { symbol: 'SOL' },
      liquidity: { usd: 10 },
    }
    await r.fulfill({
      json: {
        pairs: [
          entry,
          entry,
          { ...entry, chainId: 'bsc' },
          { ...entry, baseToken: { address: 'invalid', symbol: 'Fake' } },
        ],
      },
      headers: { 'access-control-allow-origin': '*' },
    })
  })
  await p.getByRole('searchbox').fill('gui hang loat')
  await expect(p.locator('.card')).toHaveCount(1)
  await expect(p.locator('.card')).toContainText('Multi Sender')
  await click(p, 'Trade tokens')
  await click(p, 'Split total')
  await click(p, '0.25')
  await p.keyboard.press('Control+k')
  const field = p.getByLabel('Token address')
  await expect(field).toBeFocused()
  await field.fill('usdc')
  await field.press('Enter')
  await expect(p.locator('.tokenMatches > button')).toHaveCount(1)
  await p.locator('.tokenMatches > button').click()
  await expect(field).toHaveValue(mint)
  await expect(p.getByLabel('Total budget')).toHaveValue('0.25')
  await click(p, 'Clear token')
  await field.fill('not a public address')
  await expect(p.locator('.tokenField [role=status]')).toContainText('Check the token address')
  await field.fill(mint)
  await expect(p.locator('.tokenField .mint')).toHaveCount(1)
  expect(asked).toEqual(['usdc'])
})

test('wallet picker, transfer totals and sender conflict checks', async ({ page: p }) => {
  await create(p)
  await generate(p, 'Kho', 3)
  const wallets = await p
    .locator('.walletRow a')
    .evaluateAll((nodes) => nodes.map((a) => a.getAttribute('title')!))
  await click(p, 'Multi Sender')
  const picker = form(p).getByLabel('Choose from your wallets')
  await picker.selectOption(wallets[1])
  await picker.selectOption(wallets[2])
  await expect(picker).toBeDisabled()
  await form(p).getByPlaceholder('Optional').fill('0.05')
  await expect(form(p).locator('.transferTotal')).toContainText('0.1 SOL')
  await form(p).locator('textarea').fill([wallets[1], wallets[1]].join('\n'))
  await expect(form(p)).toContainText('Combine duplicate recipients')
  await click(p, 'Close')
  await click(p, 'Multi Collect')
  await picker.selectOption(wallets[0])
  await click(p, 'Select up to 20')
  await expect(form(p).locator('.checks input:checked')).toHaveCount(2)
  await expect(form(p).locator('.checks input').first()).toBeDisabled()
  await form(p).getByPlaceholder('0.00').fill('0.15')
  await expect(form(p).locator('.transferTotal')).toContainText('0.3 SOL')
})

async function fullyVisible(p: Page) {
  return p.locator('.matrixScroll').evaluate((el) => {
    const area = el.getBoundingClientRect()
    return [...el.querySelectorAll('.walletCell')].filter((node) => {
      const r = node.getBoundingClientRect()
      return (
        r.width > 0 &&
        r.top >= Math.max(0, area.top) &&
        r.bottom <= Math.min(innerHeight, area.bottom) &&
        r.left >= area.left &&
        r.right <= area.right
      )
    }).length
  })
}

test('2,000 wallets: bounded grid, range selection, encrypted group and pin, trade handoff', async ({
  page: p,
  context,
}) => {
  test.setTimeout(90_000)
  const batches: string[][] = []
  await context.route('https://solana-rpc.publicnode.com/**', async (route) => {
    const { method, params } = route.request().postDataJSON()
    let result: unknown = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
    if (method === 'getMultipleAccounts') {
      const owners: string[] = params[0]
      batches.push(owners)
      result = { value: owners.map(() => ({ lamports: 10001 })) }
    } else expect(method).toBe('getGenesisHash')
    await route.fulfill({
      json: { jsonrpc: '2.0', id: 1, result },
      headers: { 'access-control-allow-origin': '*' },
    })
  })
  await p.setViewportSize({ width: 1366, height: 768 })
  await create(p)
  for (let i = 0; i < 2000; i += 150) {
    await click(p, 'Generate')
    const count = Math.min(150, 2000 - i)
    await form(p).locator('[name=count]').fill(String(count))
    await click(p, 'Generate wallets')
    await expect(p.locator('.boardHead h2 span')).toHaveText(String(i + count))
  }
  const cells = p.locator('.cellPick'),
    search = p.getByLabel('Find wallets'),
    selected = p.locator('.selectedOnly')
  await expect(p.getByLabel('Grid density')).toHaveValue('table')
  await expect(p.locator('.matrixHeads .nativeNumber').first()).toHaveText('SOL')
  await expect(p.locator('.matrixHeads .assetNumber').first()).toHaveText('Token')
  await expect.poll(() => fullyVisible(p)).toBeGreaterThanOrEqual(64)
  await p.getByLabel('Grid density').selectOption('compact')
  await expect.poll(() => fullyVisible(p)).toBeGreaterThanOrEqual(110)
  expect(await cells.count()).toBeLessThan(190)
  await p.getByLabel('Grid density').selectOption('dense')
  await expect.poll(() => fullyVisible(p)).toBeGreaterThanOrEqual(160)
  await click(p, 'Select all')
  await expect(selected).toContainText('2000')
  await expect(p.locator('.boardBulk .miniBuy')).toHaveCount(0)
  expect(batches).toHaveLength(0)
  await p.locator('.boardRefresh').click()
  await expect(p.locator('.boardTime')).toContainText('2000/2000')
  await expect(p.locator('.boardTotals b')).toHaveText('0.020002 SOL')
  expect(batches).toHaveLength(20)
  expect(new Set(batches.flat()).size).toBe(2000)
  await expect.poll(() => fullyVisible(p)).toBeGreaterThanOrEqual(160)
  await click(p, 'Clear')
  await cells.first().click()
  await click(p, 'Last wallet')
  await expect(cells.last()).toBeFocused()
  await expect(cells.last()).toHaveAccessibleName(/Wallet 2000 ·/)
  await expect(cells.last().locator('strong')).toContainText('2000')
  await cells.last().click()
  await expect(selected).toContainText('· 2')
  await search.fill('Wallet 1111')
  await expect(cells).toHaveCount(1)
  await expect(p.locator('.boardSelection .gold')).toHaveText('2 hidden')
  await selected.click()
  await expect(cells).toHaveCount(2)
  await expect(cells.first()).toHaveAccessibleName(/Wallet 1 ·/)
  await click(p, 'Group')
  await form(p).locator('[name=group]').fill('Nhóm riêng')
  await click(p, 'Apply changes')
  await expect(form(p)).toHaveCount(0)
  await expect(p.getByLabel('Wallet group').locator('option')).toHaveCount(2)
  await click(p, 'Pin')
  await click(p, 'Apply changes')
  await expect(form(p)).toHaveCount(0)
  await click(p, 'Lock vault')
  await expect(cells).toHaveCount(0)
  await unlock(p)
  await expect(p.locator('.boardTotals')).toHaveCount(0)
  expect(batches).toHaveLength(20)
  await expect(cells.nth(1)).toHaveAccessibleName(/Wallet 2000 ·/)
  await search.fill('nhom rieng')
  await expect(cells).toHaveCount(2)
  await click(p, 'Select all')
  await p.locator('.boardBulk .miniSell').click()
  await expect(selected).toHaveText('Selected · 2/20')
  await expect(p.locator('.ticket .sell')).toHaveAttribute('aria-pressed', 'true')
  await selected.click()
  await expect(cells).toHaveCount(2)
  await expect(cells.last()).toHaveAccessibleName(/Wallet 2000 ·/)
  await click(p, 'Clear')
  await cells.nth(2).click()
  await cells.nth(12).click({ modifiers: ['Shift'] })
  await expect(selected).toHaveText('Selected · 11/20')
  await cells.nth(25).click({ modifiers: ['Shift'] })
  await expect(selected).toHaveText('Selected · 11/20')
  await click(p, 'Add first 9')
  await expect(selected).toHaveText('Selected · 20/20')
  await expect(cells.nth(25)).toHaveAttribute('aria-disabled', 'true')
  await click(p, 'Expand grid')
  await expect(p.locator('.ticket')).not.toBeVisible()
  await expect.poll(() => fullyVisible(p)).toBeGreaterThanOrEqual(160)
  await p.keyboard.press('Escape')
  await expect(p.locator('.ticket')).toBeVisible()
  await click(p, 'List view')
  await expect(p.locator('.tradeRow')).toHaveCount(20)
  await click(p, 'Wallet grid')
  await expect(selected).toHaveText('Selected · 20/20')
  await click(p, 'Lock vault')
  await expect(cells).toHaveCount(0)
})

test('large balance snapshots only request matched wallets and keep SOL if the new mint fails', async ({
  page: p,
  context,
}) => {
  const sizes: number[] = []
  let fail = true
  await context.route('https://solana-rpc.publicnode.com/**', async (route) => {
    const { method, params } = route.request().postDataJSON()
    let result: unknown = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
    if (method === 'getMultipleAccounts') {
      const owners: string[] = params[0]
      sizes.push(owners.length)
      const value = owners.map((_, i) => ({ lamports: i * 1000000000 }))
      if (fail && owners.length === 100) value.pop()
      result = { value }
    } else expect(method).toBe('getGenesisHash')
    await route.fulfill({
      json: { jsonrpc: '2.0', id: 1, result },
      headers: { 'access-control-allow-origin': '*' },
    })
  })
  await create(p)
  await generate(p, 'Trader', 150)
  const pick = p.locator('.cellPick'),
    refresh = p.locator('.boardRefresh'),
    filter = p.getByLabel('Filter wallets')
  await click(p, 'Last wallet')
  await expect(pick.last()).toBeFocused()
  expect(sizes).toEqual([])
  await refresh.click()
  await expect(p.locator('.boardTotals')).toContainText('Incomplete')
  await expect(p.locator('.boardTotals b')).toContainText('— SOL')
  await expect(pick.last().locator('.nativeNumber')).toHaveText('49')
  await click(p, 'First wallet')
  await expect(pick.first().locator('.nativeNumber')).toHaveText('—')
  await filter.selectOption('empty')
  await expect(pick).toHaveCount(1)
  await expect(pick.first()).toHaveAccessibleName(/Trader 101 ·/)
  fail = false
  await click(p, 'Incomplete · retry')
  await expect(p.locator('.boardTime')).toContainText('150/150')
  await expect(pick).toHaveCount(2)
  await filter.selectOption('all')
  await p.getByLabel('Sort wallets').selectOption('nativeDesc')
  await expect(pick.first()).toHaveAccessibleName(/Trader 100 ·/)
  await pick.first().click()
  await expect(p.locator('.boardTotals b')).toHaveAttribute('title', '99')
  await p.locator('.selectedOnly').click()
  await expect(pick).toHaveCount(1)
  expect(sizes).toEqual([100, 50, 100, 50])
  await refresh.click()
  await expect(p.locator('.boardTime')).toContainText('1/1')
  expect(sizes.at(-1)).toBe(1)
  await click(p, 'Hide')
  await expect(p.locator('.boardTotals')).toHaveCount(0)
  await expect(pick.first().locator('.nativeNumber')).toHaveText('—')
  await expect(pick.first()).not.toHaveAttribute('title', /99 SOL/)
  await click(p, 'Trade')
  await refresh.click()
  await expect(p.locator('.boardTime')).toContainText('150/150')
  await click(p, 'JUP')
  await expect(p.locator('.boardTotals')).toContainText('Incomplete')
  await expect(p.locator('.boardTotals .assetNumber')).toHaveText('— JUP')
  await expect(pick.nth(3).locator('.nativeNumber')).toHaveText('3')
  expect(sizes).toEqual([100, 50, 100, 50, 1, 100, 50, 1])
})

test('grid EVM multicalls, token totals, sort and insufficient funds use exact wallet addresses', async ({
  page: p,
  context,
}) => {
  const mc = new Interface([
    'function aggregate3((address target,bool allowFailure,bytes callData)[]) payable returns ((bool success,bytes returnData)[])',
  ])
  const batches: number[] = []
  const word = (n: bigint) => AbiCoder.defaultAbiCoder().encode(['uint256'], [n])
  await context.route('https://bsc-rpc.publicnode.com/**', async (route) => {
    const { method, params } = route.request().postDataJSON()
    let result = '0x38'
    if (method === 'eth_call') {
      if (params[0].data === '0x313ce567') result = word(6n)
      else {
        const [calls] = mc.decodeFunctionData('aggregate3', params[0].data)
        batches.push(calls.length)
        const token = calls[0].callData.startsWith('0x70a08231')
        result = mc.encodeFunctionResult('aggregate3', [
          Array.from({ length: calls.length }, (_, i) => [
            true,
            word(
              token
                ? calls[0].target.toLowerCase().startsWith('0x55d398')
                  ? 8000000n
                  : BigInt(i + 1) * 1000001n
                : i === 0
                  ? 0n
                  : 10n ** 18n,
            ),
          ]),
        ])
      }
    } else expect(method).toBe('eth_chainId')
    await route.fulfill({
      json: { jsonrpc: '2.0', id: 1, result },
      headers: { 'access-control-allow-origin': '*' },
    })
  })
  await chain(p, 'BNB Chain')
  await create(p)
  await generate(p, 'Desk', 80)
  await click(p, 'Trade')
  await click(p, 'CAKE')
  await p.locator('.boardRefresh').click()
  await expect(p.locator('.boardTime')).toContainText('80/80')
  expect(batches.sort((a, b) => a - b)).toEqual([5, 5, 75, 75])
  await p.locator('.ticket .sell').click()
  const pick = p.locator('.cellPick')
  await pick.first().click()
  await pick.nth(1).click()
  await expect(p.locator('.orderTotal')).toHaveText('0.75 CAKE')
  await expect(p.locator('.boardWarning')).toContainText('1 wallet')
  await click(p, 'See details')
  await expect(p.locator('.lowFunds')).toContainText('Desk 1 ·')
  await p.locator('.lowFunds button').click()
  await expect(p.locator('.boardWarning')).toHaveCount(0)
  await expect(p.locator('.orderTotal')).toHaveText('0.5 CAKE')
  await p.getByLabel('Sort wallets').selectOption('token')
  await expect(pick.first()).toHaveAccessibleName(/Desk 75 ·/)
  await expect(p.locator('.boardTotals .assetNumber')).toHaveAttribute('title', '2.000002')
  await click(p, 'USDT')
  await expect(p.locator('.boardTotals .assetNumber')).toHaveText('8 USDT')
  await expect(p.locator('.orderTotal')).toHaveText('2 USDT')
  expect(batches.slice(4)).toEqual([75, 5])
})

test('amount labels retain tiny balances and never round up wallet funds', () => {
  expect(brief()).toBe('—')
  expect(brief('0')).toBe('0')
  expect(brief('0.000000000000000001')).toBe('1e-18')
  expect(brief('0.000000000000002593')).toBe('2.593e-15')
  expect(brief('123456789000.23511111111', 9)).toBe('123.4567B')
  expect(brief('999.999999999999999999', 8)).toBe('999.9999')
  expect(brief('12345.1234567', 10)).toBe('12,345.123')
})

test('wallet table and Trade share both balances, keep exact values, refresh only the requested set', async ({
  page: p,
  context,
}) => {
  await p.clock.install()
  const mc = new Interface([
    'function aggregate3((address target,bool allowFailure,bytes callData)[]) payable returns ((bool success,bytes returnData)[])',
  ])
  const word = (n: bigint) => AbiCoder.defaultAbiCoder().encode(['uint256'], [n])
  const queries: string[][] = []
  let refresh = 0
  await context.route('https://bsc-rpc.publicnode.com/**', async (route) => {
    const { method, params } = route.request().postDataJSON()
    let result = '0x38'
    if (method === 'eth_call') {
      if (params[0].data === '0x313ce567') result = word(18n)
      else {
        const [calls] = mc.decodeFunctionData('aggregate3', params[0].data)
        queries.push(Array.from(calls, (c: { callData: string }) => c.callData.slice(-40)))
        const values = calls[0].callData.startsWith('0x70a08231')
          ? [1n, 123456789000123456789012345678n, 0n]
          : [0n, BigInt(++refresh) * 10n ** 18n, 10n ** 18n]
        result = mc.encodeFunctionResult('aggregate3', [values.map((n) => [true, word(n)])])
      }
    } else expect(method).toBe('eth_chainId')
    await route.fulfill({
      json: { jsonrpc: '2.0', id: 1, result },
      headers: { 'access-control-allow-origin': '*' },
    })
  })
  await chain(p, 'BNB Chain')
  await create(p)
  await generate(p, 'Funds', 3)
  await click(p, 'Balance token')
  await form(p).getByRole('button', { name: /CAKE/ }).click()
  await expect(p.locator('.tableHead .assetNumber')).toHaveText('CAKE')
  expect(queries).toHaveLength(0)
  await click(p, 'Fetch balances')
  const ledger = p.locator('.walletRow:not(.tableHead)')
  await expect(ledger.first().locator('.assetNumber')).toContainText('0.000000000000000001')
  await expect(ledger.nth(1).locator('.assetNumber')).toContainText('123456789000.123456789012345678')
  await expect(ledger.nth(1).locator('.nativeNumber')).toContainText('1')
  await click(p, 'Wallet grid')
  const cells = p.locator('.cellPick')
  await expect(p.locator('.matrixHeads')).toContainText('BNB')
  await expect(p.locator('.matrixHeads')).toContainText('CAKE')
  await expect(cells.first().locator('.assetNumber')).toHaveText('1e-18')
  await p.getByLabel('Filter wallets').selectOption('stranded')
  await expect(cells).toHaveCount(1)
  await p.locator('.cellMore').first().click()
  await expect(form(p)).toContainText('0.000000000000000001')
  await click(p, 'Close')
  await p.getByLabel('Filter wallets').selectOption('both')
  await expect(cells).toHaveCount(1)
  await cells.first().click()
  await p.locator('.boardBulk .miniSell').click()
  await expect(p.locator('.holdings').nth(1)).toContainText('BNB')
  await expect(p.locator('.holdings').nth(1)).toContainText('CAKE')
  expect(queries).toHaveLength(2)
  await click(p, 'Wallet grid')
  await p.getByLabel('Balance refresh interval').selectOption('15')
  await p.getByLabel('Find wallets').fill('Funds 2')
  await expect(cells).toHaveCount(1)
  await expect(cells.first()).toHaveAccessibleName(/Funds 2 ·/)
  await p.clock.fastForward(16000)
  await expect(cells.first().locator('.nativeNumber')).toHaveText('2')
  expect(queries).toHaveLength(4)
  expect(queries.every((batch) => batch.join() === queries[0].join())).toBeTruthy()
  await click(p, 'Hide')
  await p.clock.fastForward(32000)
  expect(queries).toHaveLength(4)
  await expect(cells.first().locator('.nativeNumber')).toHaveText('—')
})

test('switching SPL mints retains SOL and ignores an obsolete token response', async ({
  page: p,
  context,
}) => {
  const usdc = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    jup = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
  const owner = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
  await create(p)
  await generate(p, 'Vault', 3)
  const wallets = await p
    .locator('.walletRow a')
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('title')!))
  let nativeReads = 0,
    assetReads = 0,
    mint = ''
  let release!: () => void
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  await context.route('https://solana-rpc.publicnode.com/**', async (route) => {
    const { method, params } = route.request().postDataJSON()
    let result: unknown = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
    if (method === 'getMultipleAccounts') {
      const keys: string[] = params[0]
      if (keys.length === 1) {
        mint = keys[0]
        result = { value: [{ owner, data: { parsed: { type: 'mint', info: { decimals: 6 } } } }] }
      } else if (keys[0] === wallets[0]) {
        nativeReads++
        result = { value: [{ lamports: 750000000 }, null, { lamports: 3 }] }
      } else {
        const requested = mint
        assetReads++
        if (requested === usdc) await hold
        result = {
          value: wallets.map((address, i) =>
            i === 1
              ? null
              : {
                  owner,
                  data: {
                    parsed: {
                      type: 'account',
                      info: {
                        mint: requested,
                        owner: address,
                        tokenAmount: { amount: requested === jup ? '1234567' : '8888888' },
                      },
                    },
                  },
                },
          ),
        }
      }
    } else expect(method).toBe('getGenesisHash')
    await route
      .fulfill({ json: { jsonrpc: '2.0', id: 1, result }, headers: { 'access-control-allow-origin': '*' } })
      .catch(() => {})
  })
  await click(p, 'Wallet grid')
  await click(p, 'Balance token')
  await form(p).getByRole('button', { name: /USDC/ }).click()
  await p.locator('.boardRefresh').click()
  const cells = p.locator('.cellPick')
  try {
    await expect.poll(() => assetReads).toBe(1)
    await expect(cells.first().locator('.nativeNumber')).toHaveText('0.75')
    await click(p, 'Balance token')
    await form(p).getByRole('button', { name: /JUP/ }).click()
    await expect(cells.first().locator('.assetNumber')).toHaveText('1.234567')
  } finally {
    release()
  }
  await expect(p.locator('.boardTotals .assetNumber')).toHaveText('2.469134 JUP')
  await expect(cells.nth(1).locator('.assetNumber')).toHaveText('0')
  await expect(cells.nth(2).locator('.nativeNumber')).toHaveAttribute('title', '0.000000003 SOL')
  await p.locator('.matrixHeads .assetNumber').first().click()
  await expect(cells.last()).toHaveAccessibleName(/Vault 2 ·/)
  await p.locator('.matrixHeads .assetNumber').first().click()
  await expect(cells.first()).toHaveAccessibleName(/Vault 2 ·/)
  expect(nativeReads).toBe(1)
  expect(assetReads).toBe(2)
})

test('mobile grid keeps watch-only wallets out of orders, supports details and chain changes', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await create(p)
  await generate(p, 'Hold', 30)
  await click(p, 'Import')
  await click(p, 'Watch only')
  await form(p)
    .locator('textarea')
    .fill(bs58.encode(randomBytes(32)))
  await click(p, 'Import wallets')
  await expect(p.locator('.boardHead h2 span')).toHaveText('31')
  await p.getByLabel('Filter wallets').selectOption('watch')
  await p.locator('.cellPick').click()
  await expect(p.locator('.boardBulk')).toContainText('Includes watch-only')
  await p.locator('.cellMore').click()
  await expect(form(p)).toContainText('Watch only')
  await expect(form(p).locator('.miniBuy')).toHaveCount(0)
  await click(p, 'Close')
  await click(p, 'Trade')
  await click(p, 'Select wallets · 0/30')
  await expect(p.locator('.boardHead h2 span')).toHaveText('30')
  await expect.poll(() => fullyVisible(p)).toBeGreaterThanOrEqual(16)
  await p.locator('.cellPick').first().click()
  await click(p, 'Last wallet')
  await p.locator('.cellPick').last().click()
  await p.setViewportSize({ width: 320, height: 660 })
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await click(p, 'Done')
  await expect(p.locator('.openTradeGrid')).toContainText('2/30')
  await chain(p, 'BNB Chain')
  await expect(p.locator('.walletBoard')).toHaveCount(0)
  await expect(p.locator('.tradeWallets')).toContainText('Add a signing wallet')
})

test('mobile trade works without unlocking, clears incompatible orders when switching networks', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 360, height: 800 })
  await click(p, 'Trade')
  await click(p, 'USDC')
  await click(p, '0.1')
  await expect(p.getByLabel('Token address')).toHaveValue(/^EPj/)
  await click(p, 'BNB Chain')
  await expect(p.getByLabel('Token address')).toBeEmpty()
  await expect(p.getByLabel('Amount per wallet')).toBeEmpty()
  await click(p, 'CAKE')
  await p.locator('.ticket .primary').click()
  await expect(form(p)).toContainText('Create vault')
  await click(p, 'Close')
  await expect(p.locator('.tradePage')).toBeVisible()
  await expect(p.getByLabel('Token address')).toHaveValue(/^0x0E09/i)
  await click(p, 'English / Tiếng Việt')
  await expect(p.locator('.ticket .sell')).toHaveText('Bán')
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})

test('home, favorites, filters and exact decimal conversion on small screens', async ({ page: p }) => {
  await p.setViewportSize({ width: 375, height: 812 })
  await expect(p.locator('.card')).toHaveCount(12)
  await click(p, 'Favorite Unit Converter')
  await click(p, 'Favorites')
  await expect(p.locator('.card')).toHaveCount(1)
  await p.locator('.launch').click()
  await form(p).getByRole('textbox').fill('123456789.123456789')
  await expect(form(p)).toContainText('123456789123456789')
  await click(p, 'Reverse')
  await expect(form(p)).toContainText('123456789.123456789')
  await click(p, 'Close')
  await p.reload()
  await click(p, 'Favorites')
  await expect(p.locator('.card')).toHaveCount(1)
  await p.getByRole('searchbox').fill('wallet manager')
  await expect(p.locator('.card')).toHaveCount(1)
  await create(p)
  await generate(p)
  await expect(p.locator('.walletRow').last()).toContainText('Test wallet')
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
})

test('encrypted backup, edits, reset session, restore in a separate browser profile', async ({
  page: p,
  browser,
}) => {
  await create(p)
  await generate(p, 'Local Only', 2)
  const first = await p.locator('.walletRow a').first().getAttribute('title')
  await p.getByTitle('Wallet details').first().click()
  await form(p).locator('[name=name]').fill('Treasury')
  await click(p, 'Save changes')
  await expect(p.locator('.workspace')).toContainText('Treasury')
  await p.getByTitle('Receive').first().click()
  await expect(form(p).locator('.qr')).toBeVisible()
  await click(p, 'Close')
  await click(p, 'Backup')
  const downloading = p.waitForEvent('download')
  await click(p, 'Download .4dev backup')
  const file = await downloading
  const body = await readFile(await file.path())
  for (const word of [password, first!, 'Treasury', 'Local Only']) expect(body.includes(word)).toBe(false)
  expect(
    await p.evaluate(
      (pwd) => [localStorage, sessionStorage].some((s) => JSON.stringify(s).includes(pwd)),
      password,
    ),
  ).toBe(false)
  await p.reload()
  await expect(form(p)).toContainText('Unlock vault')
  await form(p).locator('[name=password]').fill('wrong-password-incorrect')
  await form(p).locator('[type=submit]').click()
  await expect(p.getByRole('alert')).toContainText('Incorrect password')
  await unlock(p)
  await expect(p.locator('.walletRow a').first()).toHaveAttribute('title', first!)
  const other = await browser.newPage({ reducedMotion: 'reduce' })
  try {
    await other.goto('http://127.0.0.1:4181/')
    await click(other, 'Create vault')
    await click(other, 'Restore from backup')
    await form(other)
      .locator('input[type=file]')
      .setInputFiles({ name: 'test.4dev', mimeType: 'application/octet-stream', buffer: body })
    await unlock(other)
    await expect(other.locator('.walletRow a').first()).toHaveAttribute('title', first!)
    await expect(other.locator('.workspace')).toContainText('Treasury')
  } finally {
    await other.close()
  }
})
test('duplicate import rolls back, stale tabs cannot overwrite a vault, locks are shared', async ({
  page: p,
  context,
}) => {
  await chain(p, 'BNB Chain')
  await create(p)
  const key = Wallet.createRandom()
  await click(p, 'Import')
  await form(p).locator('textarea').fill([key.privateKey, key.privateKey].join('\n'))
  await click(p, 'Import wallets')
  await expect(p.getByRole('alert')).toContainText('Duplicate')
  await form(p).locator('textarea').fill(key.privateKey)
  await click(p, 'Import wallets')
  await expect(p.locator('.walletRow a')).toHaveAttribute('title', key.address)
  const second = await context.newPage()
  await second.goto('/#/wallets')
  await unlock(second)
  await p.getByTitle('Pin wallet').click()
  await expect(p.getByTitle('Pin wallet')).toHaveClass(/lime/)
  await click(second, 'Generate')
  await click(second, 'Generate wallets')
  await expect(second.getByRole('alert')).toContainText('another tab')
  await click(p, 'Lock vault')
  await expect(form(second)).toContainText('Unlock vault')
  await unlock(p)
  await expect(p.locator('.walletRow a')).toHaveCount(1)
})

test('recovery phrase stays local, rotates password, locks other tabs, verifies exported key', async ({
  page: p,
  context,
}) => {
  const sample = Wallet.createRandom(),
    phrase = sample.mnemonic!.phrase,
    next = randomBytes(18).toString('hex')
  const leaks: boolean[] = []
  context.on('request', (r) => {
    const body = (r.postData() || '') + r.url()
    if ([phrase, sample.privateKey, password, next].some((v) => body.includes(v))) leaks.push(true)
  })
  await chain(p, 'BNB Chain')
  await create(p)
  await click(p, 'Import')
  await click(p, 'Seed phrase')
  await form(p).locator('textarea').fill(phrase)
  await click(p, 'Import wallets')
  await expect(p.locator('.walletRow a')).toHaveAttribute('title', sample.address)
  const second = await context.newPage()
  await second.goto('/#/wallets')
  await unlock(second)
  await click(p, 'Settings')
  await click(p, 'Change password')
  for (const [k, v] of Object.entries({ old: password, next, repeat: next }))
    await form(p).locator(`[name=${k}]`).fill(v)
  await click(p, 'Update password')
  await expect(form(second)).toContainText('Unlock vault')
  await p.reload()
  const login = async (pw: string) => {
    await form(p).locator('[name=password]').fill(pw)
    await form(p).locator('[type=submit]').click()
  }
  await login(password)
  await expect(form(p)).toContainText('Incorrect password')
  await login(next)
  await p.getByTitle('Wallet details').click()
  await click(p, 'Reveal key')
  await login(password)
  await expect(form(p)).toContainText('Incorrect password')
  await login(next)
  await expect(form(p).locator('textarea')).toBeVisible()
  expect((await form(p).locator('textarea').inputValue()) === sample.privateKey).toBe(true)
  await click(p, 'Close')
  await chain(p, 'Solana')
  await click(p, 'Import')
  await click(p, 'Seed phrase')
  await form(p).locator('textarea').fill(phrase)
  await click(p, 'Import wallets')
  await expect(p.locator('.walletRow a')).toHaveCount(1)
  const state = await context.storageState({ indexedDB: true })
  expect(
    [phrase, password, next, sample.address, sample.privateKey].some((v) =>
      JSON.stringify(state).includes(v),
    ),
  ).toBe(false)
  expect(leaks.length).toBe(0)
})

test('damaged IndexedDB record fails closed and cannot replace existing wallets', async ({ page: p }) => {
  await create(p)
  await generate(p, 'Safe')
  const first = await p.locator('.walletRow a').getAttribute('title')
  const flip = () =>
    p.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('4dev-private')
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      try {
        return await new Promise<string>((resolve, reject) => {
          const tx = db.transaction('vault', 'readwrite'),
            store = tx.objectStore('vault'),
            read = store.get('local')
          read.onsuccess = () => {
            const box = read.result,
              cipher = box.contents.ciphertext
            box.contents.ciphertext = String.fromCharCode(cipher.charCodeAt(0) ^ 1) + cipher.slice(1)
            store.put(box, 'local')
          }
          tx.oncomplete = () => resolve(read.result.revision)
          tx.onabort = () => reject(tx.error)
        })
      } finally {
        db.close()
      }
    })
  await click(p, 'Lock vault')
  const revision = await flip()
  await p.reload()
  await form(p).locator('input[type=password]').fill(password)
  await form(p).locator('[type=submit]').click()
  await expect(form(p)).toContainText('damaged vault')
  await expect(form(p).getByText('Create vault')).toHaveCount(0)
  expect(await flip()).toBe(revision)
  await unlock(p)
  await expect(p.locator('.walletRow a')).toHaveAttribute('title', first!)
})

test('watch-only wallets cannot trade or send and auto-lock clears the view', async ({ page: p }) => {
  await p.clock.install()
  await chain(p, 'BNB Chain')
  await create(p)
  await click(p, 'Import')
  await click(p, 'Watch only')
  await form(p).locator('textarea').fill(Wallet.createRandom().address)
  await click(p, 'Import wallets')
  await expect(p.locator('.walletRow .miniSell')).toHaveCount(0)
  await click(p, 'Multi Sender')
  await expect(form(p)).toContainText('A signing wallet is required')
  await click(p, 'Close')
  await p.clock.fastForward(310000)
  await expect(form(p)).toContainText('Unlock vault')
  await expect(p.locator('.walletRow')).toHaveCount(0)
})

test('batch transfer reserves consecutive nonces and records an uncertain RPC delivery', async ({
  page: p,
  context,
}) => {
  const to = [Wallet.createRandom().address, Wallet.createRandom().address, Wallet.createRandom().address]
  const txs: Transaction[] = []
  await context.route('https://ethereum-sepolia-rpc.publicnode.com/**', async (r) => {
    const { method, params, id } = r.request().postDataJSON()
    let result: unknown = {
      eth_chainId: '0xaa36a7',
      eth_getBalance: '0xde0b6b3a7640000',
      eth_gasPrice: '0x3b9aca00',
      eth_estimateGas: '0x5208',
      eth_getTransactionCount: '0x2',
      eth_call: '0x',
    }[method as string]
    if (method === 'eth_sendRawTransaction') {
      txs.push(Transaction.from(params[0]))
      if (txs.length === 2) {
        await r.abort()
        return
      }
      result = keccak256(params[0])
    }
    await r.fulfill({ json: { id, jsonrpc: '2.0', result }, headers: { 'access-control-allow-origin': '*' } })
  })
  await chain(p, 'Sepolia')
  await create(p)
  await generate(p)
  await click(p, 'Multi Sender')
  await form(p)
    .locator('textarea')
    .fill(to.map((dst, i) => `${dst},0.0${i + 1}`).join('\n'))
  await click(p, 'Simulate & review')
  await expect(form(p).locator('.reviewRow')).toHaveCount(3)
  expect(txs).toHaveLength(0)
  await form(p).getByRole('checkbox').check()
  await form(p)
    .getByRole('button', { name: /Sign & send/ })
    .click()
  await expect(form(p)).toContainText('1 / 3 submitted')
  await expect(form(p)).toContainText('Batch stopped')
  expect(txs.map((t) => t.to)).toEqual(to.slice(0, 2))
  expect(txs.map((t) => t.nonce)).toEqual([2, 3])
  await click(p, 'View activity')
  await expect(p.locator('.activityRow').first()).toContainText('unknown')
  await expect(p.locator('.activityRow').last()).toContainText('pending')
  await p.reload()
  await unlock(p)
  await expect(p.locator('.activityRow').first().locator('.link')).toHaveAttribute(
    'href',
    `https://sepolia.etherscan.io/tx/${txs[1].hash}`,
  )
})

for (const solana of [false, true])
  test(`simulate and sign locally against fake ${solana ? 'Devnet' : 'Sepolia'} RPC only`, async ({
    page: p,
    context,
  }) => {
    let submitted = 0,
      wrong = !solana,
      leaked = false
    const dst = solana ? bs58.encode(randomBytes(32)) : Wallet.createRandom().address
    const answers: Record<string, unknown> = {
      eth_getBalance: '0xde0b6b3a7640000',
      eth_gasPrice: '0x3b9aca00',
      eth_estimateGas: '0x5208',
      eth_call: '0x',
      eth_getTransactionCount: '0x0',
      eth_getTransactionReceipt: { status: '0x1' },
      getGenesisHash: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
      getMultipleAccounts: { value: [{ lamports: 2000000000, owner: '11111111111111111111111111111111' }] },
      getLatestBlockhash: { value: { blockhash: bs58.encode(randomBytes(32)), lastValidBlockHeight: 99 } },
      getFeeForMessage: { value: 5000 },
      simulateTransaction: { value: { err: null } },
      getSignatureStatuses: { value: [{ err: null, confirmationStatus: 'confirmed' }] },
    }
    await context.route('https://**/*', async (r) => {
      const payload = r.request().postData() || ''
      leaked ||= payload.includes(password)
      const { method, params } = JSON.parse(payload)
      let result = answers[method]
      if (method === 'eth_chainId') result = wrong ? '0x1' : '0xaa36a7'
      if (method === 'eth_sendRawTransaction') {
        const tx = Transaction.from(params[0])
        expect(tx.chainId).toBe(11155111n)
        expect(tx.to).toBe(dst)
        expect(tx.value).toBe(10000000000000000n)
        result = keccak256(params[0])
        submitted++
      }
      if (method === 'sendTransaction') {
        const wire = Buffer.from(params[0], 'base64')
        expect(wire[0]).toBe(1)
        result = bs58.encode(wire.subarray(1, 65))
        submitted++
      }
      await r.fulfill({
        json: { id: 1, jsonrpc: '2.0', result },
        headers: { 'access-control-allow-origin': '*' },
      })
    })
    await chain(p, solana ? 'Solana Devnet' : 'Sepolia')
    await create(p)
    await generate(p)
    if (wrong) {
      await click(p, 'Fetch balances')
      await expect(p.getByRole('alert')).toContainText('Wrong RPC network')
      wrong = false
    }
    await click(p, 'Fetch balances')
    await expect(p.locator('.amount')).toContainText(solana ? '2 SOL' : '1 ETH')
    await p.getByTitle('Send', { exact: true }).click()
    await form(p).locator('textarea').fill(`${dst},0.01`)
    await click(p, 'Simulate & review')
    await expect(form(p)).toContainText('Review transactions')
    expect(submitted).toBe(0)
    await form(p).getByRole('checkbox').check()
    await form(p)
      .getByRole('button', { name: /Sign & send/ })
      .click()
    await expect(form(p)).toContainText('1 / 1 submitted')
    expect(submitted).toBe(1)
    expect(leaked).toBe(false)
    await click(p, 'View activity')
    await click(p, 'Refresh status')
    await expect(p.locator('.activityRow')).toContainText('confirmed')
  })
