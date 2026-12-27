import { decimal, rpcUrl, type Intent, type Review, type Summary, type Wallet } from './model'
import { checkNetwork, network } from './rpc'
import { normalize } from './address'

export type Prepared = {
  row: Summary
  fee: bigint
  input?: { amount: bigint; decimals: number; symbol: string }
  minimum?: { amount: bigint; decimals: number; symbol: string }
  sign(secret: string): Promise<{ hash: string; send: () => Promise<void> }>
}
export type Plan = { calls: Prepared[]; view: Review; url: string; chain: string }
function sumAsset(calls: Prepared[], field: 'input' | 'minimum') {
  const first = calls[0]?.[field]
  if (!first) return
  let sum = 0n
  for (const tx of calls) {
    const part = tx[field]
    if (!part || part.decimals !== first.decimals || part.symbol !== first.symbol)
      throw Error('Asset changed during review.')
    sum += part.amount
  }
  return `${decimal(sum, first.decimals)} ${first.symbol}`
}
export async function prepare(intent: Intent, wallets: Wallet[]): Promise<Plan> {
  const c = network(intent.network),
    url = rpcUrl(intent.rpc)
  if (!intent.transfers.length || intent.transfers.length > 20)
    throw Error('Review up to 20 transactions per batch.')
  const seen = new Set<string>()
  for (const transfer of intent.transfers) {
    const { from } = transfer
    if (!wallets.some((w) => w.address === from && !w.watch && w.family === c.family))
      throw Error('Choose a signing wallet on this network.')
    if (!intent.swap) transfer.to = await normalize(transfer.to, c.family)
    if (from === transfer.to) throw Error('Sender and recipient must be different.')
    const pair = `${from}:${transfer.to}`
    if (seen.has(pair)) throw Error('Duplicate transfer. Combine amounts for the same recipient.')
    seen.add(pair)
  }
  if (intent.token) intent.token = await normalize(intent.token, c.family)
  if (intent.swap) {
    if (intent.token || !['buy', 'sell'].includes(intent.swap.side) || 'route' in intent.swap)
      throw Error('Invalid trade route.')
    if (
      c.test ||
      !Number.isInteger(intent.swap.slippage) ||
      intent.swap.slippage < 1 ||
      intent.swap.slippage > 1000
    )
      throw Error('Choose a supported network and 0.01–10% slippage.')
    intent.swap.token = await normalize(intent.swap.token, c.family)
  }
  await checkNetwork(c, url)
  const started = Date.now()
  const adapter = c.family === 'sol' ? await import('./solana') : await import('./evm')
  const pct = intent.swap?.percent
  if (pct !== undefined) {
    if (!Number.isInteger(pct) || pct < 1 || pct > 10000 || intent.swap?.side !== 'sell')
      throw Error('Enter 0.01–100%.')
    const asset = await adapter.readBalances(
      c,
      url,
      intent.transfers.map((t) => t.from),
      intent.swap.token,
    )
    intent.transfers.forEach((row, i) => {
      const raw = (asset.raw[i] * BigInt(pct)) / 10000n
      if (!raw) throw Error(`Wallet ${i + 1} has insufficient tokens. No transaction was signed.`)
      row.amount = decimal(raw, asset.decimals)
    })
  }
  const calls = await adapter.plan(c, url, intent)
  const expires = started + (c.family === 'sol' ? 45000 : intent.swap ? 60000 : 120000)
  if (Date.now() >= expires) throw Error('Review expired. Retry with a smaller batch or faster RPC.')
  const fee = calls.reduce((sum, x) => sum + x.fee, 0n)
  return {
    calls,
    url,
    chain: c.id,
    view: {
      id: crypto.randomUUID(),
      rows: calls.map((s) => s.row),
      totalInput: sumAsset(calls, 'input'),
      minimumOutput: sumAsset(calls, 'minimum'),
      expires,
      token: intent.swap?.token || intent.token,
      totalFee: `${decimal(fee, c.decimals)} ${c.unit}`,
      rpc: new URL(url).hostname,
    },
  }
}
