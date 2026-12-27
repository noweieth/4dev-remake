export type Pair = {
  chainId: string
  pairAddress: string
  dexId: string
  baseToken: { address: string; name: string; symbol: string }
  quoteToken: { symbol: string }
  liquidity?: { usd: number }
  priceUsd?: string
  priceChange?: { h24?: number }
}
export async function searchTokens(query: string, network: string, signal?: AbortSignal) {
  if (!/^[\w.$-]{1,44}$/.test(query)) throw Error('Use a symbol or a public contract address.')
  const timeout = AbortSignal.timeout(12000)
  const res = await fetch(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(query)}`, {
    credentials: 'omit',
    redirect: 'error',
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
  })
  if (!res.ok) throw Error('DexScreener unavailable. Try later.')
  const { pairs } = (await res.json()) as { pairs?: Pair[] }
  return (pairs || [])
    .filter(
      (p) =>
        p?.chainId === network &&
        typeof p.baseToken?.address === 'string' &&
        typeof p.baseToken.symbol === 'string' &&
        typeof p.quoteToken?.symbol === 'string' &&
        typeof p.pairAddress === 'string' &&
        typeof p.dexId === 'string' &&
        (p.priceUsd == null || typeof p.priceUsd === 'string') &&
        (p.priceChange?.h24 == null || Number.isFinite(p.priceChange.h24)) &&
        (p.liquidity?.usd == null || Number.isFinite(p.liquidity.usd)),
    )
    .sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))
    .slice(0, 20)
}
