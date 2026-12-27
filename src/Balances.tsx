import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { decimal, localError, short, type Wallet } from './model'
import { checkNetwork } from './rpc'
import { normalize } from './address'
import { useHub, usePref } from './ui'

export const popular: Record<string, [string, string][]> = {
  solana: [
    ['USDC', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'],
    ['JUP', 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'],
  ],
  bsc: [
    ['CAKE', '0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82'],
    ['USDT', '0x55d398326f99059ff775485246999027b3197955'],
  ],
  ethereum: [
    ['USDC', '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48'],
    ['UNI', '0x1f9840a85d5af5bf1d1762f925bdaddc4201f984'],
  ],
  base: [['USDC', '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913']],
  arbitrum: [['USDC', '0xaf88d065e77c8cc2239327c5edb3a432268e5831']],
}

export function knownSymbol(chain: string, address: string) {
  return popular[chain]?.find(([, a]) =>
    chain === 'solana' ? a === address : a.toLowerCase() === address.toLowerCase(),
  )?.[0]
}
export function tokenLabel(s?: string) {
  return s?.replace(/[\p{C}\s]/gu, '').slice(0, 14) || ''
}

type Column = {
  raw: Map<string, bigint>
  values: Map<string, string>
  decimals?: number
  error?: string
  time?: number
}
const empty = (): Column => ({ raw: new Map(), values: new Map() })
type Scan = { request: Request; token: string; native: Column; asset: Column; done: boolean }
type Request = { addresses: string[]; history?: string; endpoint: string }
export function total(rows: Wallet[], column: Column) {
  if (column.decimals === undefined || !rows.length) return
  let amount = 0n
  for (const w of rows) {
    const n = column.raw.get(w.address)
    if (n === undefined) return
    amount += n
  }
  return decimal(amount, column.decimals)
}

// This session exists only while unlocked on Wallets or Trade. Poll only the
// explicit snapshot, never a new search result or a newly imported address.
function useSession(active: boolean) {
  const { chain, endpoint, account, wallets, tr, busy } = useHub()
  const [stored, remember] = usePref<string>('trade.token.' + chain.id, '')
  const last = typeof stored === 'string' ? stored : ''
  const [asset, setAsset] = useState({ address: '', name: '' })
  const [scope, setScope] = useState<Request>()
  const [scan, setScan] = useState<Scan>()
  const [period, setPeriod] = useState(0)
  const history = account?.history[0]?.hash
  const token = asset.address
  const latest = useRef<Scan | undefined>(undefined)
  const picked = useRef(false)
  useEffect(() => {
    let live = true
    if (last && typeof last === 'string')
      void normalize(last, chain.family)
        .then((address) => {
          if (live && !picked.current) setAsset({ address, name: '' })
        })
        .catch(() => {})
    return () => {
      live = false
    }
  }, [chain.family, last])
  function choose(address: string, name = '') {
    picked.current = true
    setAsset((prev) => ({ address, name: tokenLabel(name) || (address === prev.address ? prev.name : '') }))
    if (last !== address) remember(address)
  }
  function stop() {
    setPeriod(0)
    setScope(undefined)
    setScan(undefined)
    latest.current = undefined
  }
  const valid = active && scope?.endpoint === endpoint ? scope : undefined
  const request = useMemo(() => {
    if (!valid) return
    const existing = new Set(wallets.map((w) => w.address))
    const addresses = valid.addresses.filter((a) => existing.has(a))
    if (!addresses.length) return
    return addresses.length === valid.addresses.length && history === valid.history
      ? valid
      : { ...valid, addresses, history }
  }, [valid, history, wallets])
  useEffect(() => {
    if (!request) {
      stop()
      return
    }
    if (request !== scope) setScope(request)
  }, [request, scope])
  const requested = useMemo(() => new Set(request?.addresses), [request?.addresses])
  const refresh = (rows: Wallet[]) => {
    if (!active || !rows.length) return
    const addresses = [...new Set(rows.map((w) => w.address))]
    const repeated =
      request && addresses.length === requested.size && addresses.every((address) => requested.has(address))
    setScope({ addresses: repeated ? request.addresses : addresses, history, endpoint })
  }
  const retry = () => {
    if (request) setScope({ ...request })
  }
  useEffect(() => {
    if (!request) return
    const ctrl = new AbortController(),
      { signal } = ctrl
    const list = request.addresses
    const size = chain.family === 'sol' ? 100 : 75
    const prior = latest.current
    const same = prior?.request.addresses === list && prior.request.endpoint === endpoint
    const keepNative = prior?.request === request && !!prior.native.time && !prior.native.error
    let next: Scan = {
      request,
      token,
      done: false,
      native: same ? prior.native : empty(),
      asset: same && prior.token === token ? prior.asset : empty(),
    }
    const publish = (patch: Partial<Scan>) => {
      if (signal.aborted) return
      next = { ...next, ...patch }
      latest.current = next
      setScan(next)
    }
    const message = (e: unknown) => localError(e, tr('en', 'vi'))
    async function load() {
      publish({})
      try {
        await checkNetwork(chain, endpoint, signal)
        const adapter = chain.family === 'sol' ? await import('./solana') : await import('./evm')
        const read = async (field: 'native' | 'asset', mint: string) => {
          const result = empty()
          const initial = !next[field].values.size
          let previousFailed = false
          for (let i = 0; i < list.length; i += size) {
            try {
              signal.throwIfAborted()
              const batch = list.slice(i, i + size)
              // Read mint metadata once per scan, even for very large vaults.
              const { raw, decimals } = await adapter.readBalances(
                chain,
                endpoint,
                batch,
                mint,
                signal,
                result.decimals,
              )
              signal.throwIfAborted()
              if (
                raw.length !== batch.length ||
                raw.some((n) => n < 0n) ||
                (result.decimals !== undefined && result.decimals !== decimals)
              )
                throw Error('Inconsistent RPC response.')
              result.decimals = decimals
              batch.forEach((a, j) => {
                result.raw.set(a, raw[j])
                result.values.set(a, decimal(raw[j], decimals))
              })
              previousFailed = false
              if (initial && i + size < list.length)
                publish({ [field]: { ...result, raw: new Map(result.raw), values: new Map(result.values) } })
            } catch (e) {
              if (signal.aborted) return
              result.error = message(e)
              // Skip one broken batch without retrying an invalid mint or hammering a failing RPC.
              if (previousFailed || (mint && result.decimals === undefined)) break
              previousFailed = true
            }
          }
          if (!result.error) result.time = Date.now()
          publish({ [field]: result })
        }
        await Promise.all([!keepNative && read('native', ''), token && read('asset', token)])
      } catch (e) {
        publish({ native: { ...empty(), error: message(e) }, asset: empty() })
      } finally {
        publish({ done: true })
      }
    }
    void load()
    return () => ctrl.abort()
  }, [request, chain, endpoint, token])
  const current =
    scan && request && scan.request.addresses === request.addresses && scan.request.endpoint === endpoint
      ? scan
      : undefined
  const loading = !!request && (current?.request !== request || current.token !== token || !current.done)
  const native = current?.native ?? empty(),
    column = current?.token === token ? current.asset : empty()
  const count = requested.size
  const loaded = useMemo(() => {
    if (!token) return native.raw.size
    let matches = 0
    for (const address of column.raw.keys()) if (native.raw.has(address)) matches++
    return matches
  }, [token, native.raw, column.raw])
  const pending = (address: string) => loading && requested.has(address)
  const time = token ? Math.min(native.time ?? 0, column.time ?? 0) : native.time
  const error = native.error || column.error
  useEffect(() => {
    if (!period || !request || loading || busy) return
    const timer = window.setInterval(() => {
      if (!document.hidden && !document.querySelector('dialog[open]')) setScope({ ...request })
    }, period * 1000)
    return () => clearInterval(timer)
  }, [request, loading, period, busy])
  return {
    token,
    symbol: knownSymbol(chain.id, token) || asset.name || (token ? short(token, 3) : ''),
    last,
    choose,
    native,
    asset: column,
    count,
    loaded,
    pending,
    loading,
    error,
    time,
    refresh,
    retry,
    stop,
    period,
    setPeriod,
  }
}
export type BoardBalances = ReturnType<typeof useSession>
const BalanceContext = createContext<BoardBalances>(null!)
export const useBalances = () => useContext(BalanceContext)
export function BalanceSession({ children, active }: { children: ReactNode; active: boolean }) {
  const data = useSession(active)
  return <BalanceContext.Provider value={data}>{children}</BalanceContext.Provider>
}

export function LiveControl({ funds }: { funds: BoardBalances }) {
  const { tr } = useHub()
  return (
    <select
      className="liveControl"
      aria-label={tr('Balance refresh interval', 'Chu kỳ cập nhật số dư')}
      title={tr('Only addresses in the last request', 'Chỉ các ví trong lần tải gần nhất')}
      value={funds.period}
      onChange={(e) => funds.setPeriod(Number(e.target.value))}
    >
      <option value={0}>{tr('Manual', 'Thủ công')}</option>
      {[15, 30, 60].map((s) => (
        <option key={s} value={s}>
          ↻ {s}s
        </option>
      ))}
    </select>
  )
}
