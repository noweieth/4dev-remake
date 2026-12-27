import { useEffect, useState } from 'react'
import { ChartCandlestick, ExternalLink, Radio, RefreshCw } from 'lucide-react'
import { ChainIcon, CopyButton, useHub } from './ui'
import { short, wrappedNative } from './model'
import { checkNetwork } from './rpc'

type Pair = {
  baseToken: { address: string; symbol: string; name: string }
  quoteToken?: { symbol: string }
  priceUsd?: string
  dexId: string
  liquidity?: { usd: number }
  volume?: { h24: number }
  marketCap?: number
  priceChange?: { h24: number }
  pairAddress: string
}
const price = (n?: number) =>
  n != null && Number.isFinite(n)
    ? new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumSignificantDigits: 6,
      }).format(n)
    : '—'
const compact = (n?: number) =>
  n != null && Number.isFinite(n)
    ? new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        notation: 'compact',
        maximumFractionDigits: 2,
      }).format(n)
    : '—'
const networks: Record<string, string> = {
  ethereum: 'eth',
  bsc: 'bsc',
  base: 'base',
  arbitrum: 'arbitrum',
  solana: 'solana',
}

export function useMarket(token: string) {
  const { chain } = useHub()
  const [pair, set] = useState<Pair>(),
    [loading, load] = useState(false),
    [refresh, update] = useState(0)
  const asset = token || wrappedNative[chain.id]
  const matches = (p: Pair) =>
    typeof p?.baseToken?.address === 'string' &&
    (chain.family === 'sol'
      ? p.baseToken.address === asset
      : p.baseToken.address.toLowerCase() === asset?.toLowerCase())
  useEffect(() => {
    if (!asset) return
    const controller = new AbortController()
    let active = true
    set(undefined)
    async function pull() {
      if (!active || document.hidden) return
      load(true)
      try {
        const res = await fetch(
          `https://api.dexscreener.com/token-pairs/v1/${chain.id}/${encodeURIComponent(asset)}`,
          { credentials: 'omit', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) },
        )
        const rows: Pair[] = res.ok ? await res.json() : []
        const match = rows
          .filter(
            (p) =>
              matches(p) &&
              typeof p.pairAddress === 'string' &&
              typeof p.baseToken.symbol === 'string' &&
              typeof p.quoteToken?.symbol === 'string' &&
              typeof p.dexId === 'string' &&
              (p.priceChange?.h24 == null || Number.isFinite(p.priceChange.h24)),
          )
          .sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0]
        if (active) set(match)
      } catch {
        if (active) set(undefined)
      } finally {
        if (active) load(false)
      }
    }
    void pull()
    const interval = setInterval(pull, 45000)
    return () => {
      active = false
      clearInterval(interval)
      controller.abort()
    }
  }, [asset, chain, refresh])
  return { pair: pair && matches(pair) ? pair : undefined, loading, refresh: () => update((i) => i + 1) }
}

type Candle = [number, number, number, number, number, number]
function Chart({ pair, asset }: { pair: string; asset: string }) {
  const { chain, tr } = useHub()
  const [rows, set] = useState<Candle[]>([]),
    [period, select] = useState(1),
    [hover, show] = useState<number>(),
    [busy, wait] = useState(true)
  useEffect(() => {
    const network = networks[chain.id],
      controller = new AbortController()
    if (!network) {
      wait(false)
      return
    }
    let active = true
    async function fetchBars() {
      try {
        const r = await fetch(
          `https://api.geckoterminal.com/api/v2/networks/${network}/pools/${encodeURIComponent(pair)}/ohlcv/hour?aggregate=${period === 1 ? 1 : 4}&limit=${period === 1 ? 24 : 42}&currency=usd&token=${encodeURIComponent(asset)}`,
          { credentials: 'omit', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) },
        )
        if (!r.ok) throw Error()
        const data: Candle[] = (await r.json()).data.attributes.ohlcv_list
        if (active)
          set(
            data
              .slice(0, 42)
              .filter((c) => c.length === 6 && c.every(Number.isFinite))
              .reverse(),
          )
      } catch {
        if (active) set([])
      } finally {
        if (active) wait(false)
      }
    }
    set([])
    show(undefined)
    wait(true)
    void fetchBars()
    const timer = setInterval(() => {
      if (!document.hidden) void fetchBars()
    }, 180000)
    return () => {
      active = false
      controller.abort()
      clearInterval(timer)
    }
  }, [pair, period, chain, asset])
  const min = Math.min(...rows.map((v) => v[3])),
    max = Math.max(...rows.map((v) => v[2])),
    step = 300 / rows.length
  const y = (v: number) => 111 - (99 * (v - min)) / (max - min || 1),
    volume = Math.max(1, ...rows.map((v) => v[5]))
  const selected = hover !== undefined ? rows[hover] : undefined
  return (
    <div className="chartPane">
      <div className="row spread">
        <b>{selected ? price(selected[4]) : tr('Price chart', 'Biểu đồ giá')}</b>
        <div className="row">
          {[1, 7].map((v) => (
            <button key={v} aria-pressed={v === period} onClick={() => select(v)}>
              {v === 1 ? '24H' : '7D'}
            </button>
          ))}
        </div>
      </div>
      {rows.length > 1 ? (
        <>
          <svg
            viewBox="0 0 300 152"
            role="img"
            aria-label="OHLCV"
            onPointerLeave={() => show(undefined)}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect()
              show(
                Math.max(
                  0,
                  Math.min(rows.length - 1, Math.floor(((e.clientX - box.x) / box.width) * rows.length)),
                ),
              )
            }}
          >
            {[10, 44, 78, 112].map((top) => (
              <path key={top} d={`M0 ${top}h300`} stroke="#282a34" strokeDasharray="3 3" />
            ))}
            {rows.map(([time, o, h, l, c, v], i) => (
              <g
                key={time}
                transform={`translate(${(i + 0.5) * step},0)`}
                color={c >= o ? '#52d7ab' : '#ff7489'}
                opacity={hover === undefined || i === hover ? 1 : 0.63}
              >
                <line y1={y(l)} y2={y(h)} stroke="currentColor" />
                <rect
                  x={-0.31 * step}
                  width={0.62 * step}
                  y={y(Math.max(c, o))}
                  height={Math.max(1, Math.abs(y(o) - y(c)))}
                  fill="currentColor"
                  rx=".65"
                />
                <rect
                  x={-0.31 * step}
                  width={0.62 * step}
                  y={151 - (28 * v) / volume}
                  height={Math.max(1, (v / volume) * 28)}
                  fill="currentColor"
                  opacity=".35"
                />
              </g>
            ))}
            {hover !== undefined && (
              <line
                x1={step * (hover + 0.5)}
                x2={step * (hover + 0.5)}
                y2="150"
                stroke="#ffffff80"
                strokeDasharray="3 2"
              />
            )}
          </svg>
          <small>
            {selected
              ? new Date(selected[0] * 1000).toLocaleString() + ' · Vol ' + compact(selected[5])
              : 'GeckoTerminal · ' + (period === 1 ? '1h' : '4h')}
          </small>
        </>
      ) : (
        <div className="chartEmpty">
          {busy ? tr('Loading candles…', 'Đang tải nến…') : tr('Chart unavailable', 'Chưa có biểu đồ')}
        </div>
      )}
    </div>
  )
}

export function Market({
  pair,
  loading,
  refresh,
  token,
}: {
  pair?: Pair
  loading: boolean
  refresh: () => void
  token: string
}) {
  const { chain, tr } = useHub()
  const change = pair?.priceChange?.h24
  return (
    <section className="marketData">
      <div className="row spread">
        <h3>{token ? tr('Token overview', 'Thông tin token') : tr('Market overview', 'Thị trường')}</h3>
        <button className="icon quiet" aria-label="Refresh market" onClick={refresh} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'spin' : ''} />
        </button>
      </div>
      <div className="assetCard">
        <div className="row">
          <span className="chipIcon">
            {token ? <ChartCandlestick size={20} /> : <ChainIcon chain={chain} />}
          </span>
          <div className="flex">
            <strong>
              {pair?.baseToken.symbol?.slice(0, 14) || (token ? short(token) : chain.unit)}
              {pair?.quoteToken && <small> / {pair.quoteToken.symbol.slice(0, 10)}</small>}
            </strong>
            <p>
              {chain.name} {pair && `· ${pair.dexId}`}
            </p>
          </div>
          {pair && (
            <a
              className="quiet"
              title="DexScreener"
              href={`https://dexscreener.com/${chain.id}/${encodeURIComponent(pair.pairAddress)}`}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={15} />
            </a>
          )}
        </div>
        {token && (
          <div className="row">
            <code>{short(token, 8)}</code>
            <CopyButton text={token} />
          </div>
        )}
      </div>
      <div className="marketStats">
        <div>
          <small>{tr('Price', 'Giá')}</small>
          <b>{price(Number(pair?.priceUsd))}</b>
        </div>
        <div>
          <small>{tr('24h change', 'Thay đổi 24h')}</small>
          <b className={change == null ? '' : change < 0 ? 'red' : 'mint'}>
            {change == null ? '—' : `${change > 0 ? '+' : ''}${change}%`}
          </b>
        </div>
        <div>
          <small>{tr('Liquidity', 'Thanh khoản')}</small>
          <b>{compact(pair?.liquidity?.usd)}</b>
        </div>
        <div>
          <small>Vol · 24h</small>
          <b>{compact(pair?.volume?.h24)}</b>
        </div>
      </div>
      {pair ? (
        <Chart key={pair.pairAddress} pair={pair.pairAddress} asset={pair.baseToken.address} />
      ) : (
        <p className="chartEmpty">
          {loading
            ? tr('Fetching data…', 'Đang tải…')
            : tr(
                'Market data unavailable. You can still simulate a trade.',
                'Thiếu dữ liệu thị trường. Bạn vẫn có thể mô phỏng lệnh.',
              )}
        </p>
      )}
      <small className="dataNote">
        {tr(
          'Indicative prices via DexScreener. Your execution quote comes from the selected pool.',
          'Giá tham khảo từ DexScreener. Báo giá thực tế lấy từ pool đã chọn.',
        )}
      </small>
    </section>
  )
}

export function Connection() {
  const { chain, endpoint, tr, open } = useHub()
  const [status, set] = useState('')
  useEffect(() => {
    let active = true
    const query = async () => {
      const start = performance.now()
      try {
        await checkNetwork(chain, endpoint)
        if (active) set(`${Math.round(performance.now() - start)} ms`)
      } catch {
        if (active) set('offline')
      }
    }
    void query()
    const id = setInterval(() => {
      if (!document.hidden) void query()
    }, 60000)
    return () => {
      clearInterval(id)
      active = false
    }
  }, [chain, endpoint])
  return (
    <button className={status === 'offline' ? 'red' : 'mint'} onClick={() => open('settings')}>
      <Radio size={15} />{' '}
      {status === 'offline' ? tr('Check RPC', 'Kiểm tra RPC') : `${chain.name} RPC · ${status || '…'}`}
    </button>
  )
}
