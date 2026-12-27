import { chains, decimal, rpcUrl, type Chain, type Entry } from './model'
import { normalize } from './address'

export function network(id: string) {
  const chain = chains.find((c) => c.id === id)
  if (!chain) throw Error('Unknown network.')
  return chain
}
export async function rpc<T>(
  endpoint: string,
  method: string,
  params: unknown[] = [],
  signal?: AbortSignal,
): Promise<T> {
  const url = rpcUrl(endpoint)
  try {
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(13000)]) : AbortSignal.timeout(13000),
    })
    if (!res.ok) throw Error()
    const value = await res.json()
    if (value.error || !('result' in value)) throw Error()
    return value.result
  } catch {
    throw Error(`RPC failed (${method}). Check the network or choose a different RPC in Settings.`)
  }
}
export async function checkNetwork(c: Chain, url: string, signal?: AbortSignal) {
  const chainID = await rpc<string>(url, c.family === 'evm' ? 'eth_chainId' : 'getGenesisHash', [], signal)
  if (c.family === 'evm' ? Number(chainID) !== c.network : chainID !== c.network)
    throw Error('Wrong RPC network. Stopped for safety.')
}
export async function grouped<T, U>(items: T[], size: number, fn: (chunk: T[]) => Promise<U[]>) {
  const result: U[] = []
  for (let i = 0; i < items.length; i += size) result.push(...(await fn(items.slice(i, i + size))))
  return result
}
export async function balances(c: Chain, url: string, list: string[], token = '') {
  const addresses = [...new Set(await Promise.all(list.map((a) => normalize(a, c.family))))]
  if (token) token = await normalize(token, c.family)
  await checkNetwork(c, url)
  const adapter = c.family === 'sol' ? await import('./solana') : await import('./evm')
  const { raw, symbol, decimals } = await adapter.readBalances(c, url, addresses, token)
  return {
    symbol,
    decimals,
    values: addresses.map((address, i) => ({ address, value: decimal(raw[i], decimals) })),
    total: decimal(
      raw.reduce((sum, x) => sum + x, 0n),
      decimals,
    ),
  }
}
export async function txStatus(c: Chain, rpcURL: string, hash: string): Promise<Entry['status'] | null> {
  if (c.family === 'sol') {
    const res = await rpc<{ value: ({ err: unknown; confirmationStatus: string } | null)[] }>(
      rpcURL,
      'getSignatureStatuses',
      [[hash], { searchTransactionHistory: true }],
    )
    const tx = res.value[0]
    if (tx?.err) return 'failed'
    return tx && ['confirmed', 'finalized'].includes(tx.confirmationStatus) ? 'confirmed' : null
  }
  const rec = await rpc<{ status: string } | null>(rpcURL, 'eth_getTransactionReceipt', [hash])
  return rec ? (rec.status === '0x1' ? 'confirmed' : 'failed') : null
}
