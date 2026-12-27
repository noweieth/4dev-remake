import { useCallback, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  ArrowDownUp,
  Check,
  ChevronFirst,
  ChevronLast,
  Ellipsis,
  EllipsisVertical,
  Eye,
  Pin,
} from 'lucide-react'
import { short, type Wallet } from './model'
import { useHub } from './ui'
import type { BoardBalances } from './Balances'

const layout = {
  table: { width: 290, height: 29 },
  wide: { width: 530, height: 46 },
  compact: { width: 125, height: 44 },
  dense: { width: 98, height: 37 },
}
export type Density = keyof typeof layout

// Limit only the visible label. Avoid conversion to floating point, rounding a
// tiny holding to zero, or rounding an available amount up to the next unit.
export function brief(value?: string, limit = 11) {
  if (value === undefined) return '—'
  const [whole, frac = ''] = value.split('.')
  const integer = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const grouped = integer + (frac ? '.' + frac : '')
  if (grouped.length <= limit) return grouped
  const digits = (whole + frac).replace(/^0+/, '')
  if (!digits) return '0'
  const power = digits.length - frac.length - 1
  if (power >= -3 && integer.length <= limit) {
    const fraction = frac.slice(0, Math.max(0, limit - integer.length - 1)).replace(/0+$/, '')
    return integer + (fraction ? '.' + fraction : '')
  }
  const scale = Math.floor(power / 3)
  const suffix = ['', 'K', 'M', 'B', 'T'][scale] || `e${power}`
  const pivot = suffix.startsWith('e') ? 1 : (power % 3) + 1
  const tail = digits.slice(pivot, pivot + Math.max(0, limit - pivot - suffix.length - 1)).replace(/0+$/, '')
  return digits.slice(0, pivot) + (tail ? '.' + tail : '') + suffix
}

type MatrixProps = {
  rows: Wallet[]
  selected: Set<string>
  toggle: (w: Wallet, range: boolean) => void
  inspect: (w: Wallet) => void
  funds: BoardBalances
  token: string
  density: Density
  resetKey: string
  reset: () => void
  limited: boolean
  sort: string
  order: (s: string) => void
}

export default function WalletMatrix({
  rows,
  selected,
  toggle,
  inspect,
  funds,
  token,
  density,
  resetKey,
  reset,
  limited,
  sort,
  order,
}: MatrixProps) {
  const { tr, chain } = useHub()
  const ref = useRef<HTMLDivElement>(null)
  const [{ width, height, top }, resize] = useState({ width: 0, height: 0, top: 0 })
  const table = density === 'table' || density === 'wide'
  const balances = !!token || !!funds.count || table
  const { width: minWidth, height: step } =
    density === 'dense' && token
      ? { width: 130, height: 41 }
      : density === 'compact' && token
        ? { width: 166, height: 48 }
        : density === 'dense' && funds.count
          ? { width: 98, height: 35 }
          : layout[density]
  const columns = Math.max(1, Math.floor(width / minWidth))
  const cellWidth = width / columns
  const digits = table
    ? Math.min(24, Math.max(9, Math.floor(((cellWidth - 55) * 0.32) / (density === 'wide' ? 8.8 : 8))))
    : density === 'dense'
      ? 8
      : 10
  const tracks = `repeat(${columns},minmax(0,1fr))`
  const count = Math.ceil(rows.length / columns)
  const first = Math.min(Math.floor(top / step), Math.max(0, count - 1))
  const last = Math.min(count, Math.ceil((top + height) / step))
  const start = Math.max(0, first - 2) * columns
  const end = (last + 2) * columns
  const pendingFocus = useRef<number | null>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const measure = () => {
      if (el.clientWidth) resize({ width: el.clientWidth, height: el.clientHeight, top: el.scrollTop })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    measure()
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    ref.current!.scrollTop = 0
    resize((prev) => ({ ...prev, top: 0 }))
  }, [resetKey])
  useLayoutEffect(() => {
    const el = ref.current!
    if (el.clientWidth && el.scrollTop !== top) resize((prev) => ({ ...prev, top: el.scrollTop }))
    if (pendingFocus.current !== null) {
      const cell = el.querySelector<HTMLButtonElement>(`[data-position="${pendingFocus.current}"]`)
      if (cell) {
        cell.focus({ preventScroll: true })
        pendingFocus.current = null
      }
    }
  })
  const jump = useCallback(
    (index: number) => {
      const el = ref.current!
      const rowTop = Math.floor(index / columns) * step
      pendingFocus.current = index
      if (rowTop < el.scrollTop) el.scrollTop = rowTop
      else if (rowTop + step > el.scrollTop + el.clientHeight) el.scrollTop = rowTop + step - el.clientHeight
      resize((prev) => ({ ...prev, top: el.scrollTop }))
    },
    [columns, step],
  )
  const navigate = useCallback(
    (e: KeyboardEvent, index: number) => {
      const next: Record<string, number> = {
        ArrowLeft: index - 1,
        ArrowRight: index + 1,
        ArrowUp: index - columns,
        ArrowDown: index + columns,
        Home: 0,
        End: rows.length - 1,
      }
      if (!Object.hasOwn(next, e.key)) return
      e.preventDefault()
      jump(Math.min(rows.length - 1, Math.max(0, next[e.key])))
    },
    [jump, columns, rows.length],
  )
  // Keep the same elements while scrolling between two row boundaries.
  const cells = useMemo(
    () =>
      rows.slice(start, end).map((w, i) => {
        const on = selected.has(w.address),
          native = funds.native?.values.get(w.address),
          asset = funds.asset?.values.get(w.address)
        const watch = w.watch ? tr('Watch only', 'Theo dõi') : ''
        const holding = balances
        // Preserve the sequence number when a common name prefix is clipped.
        const suffix = w.name.match(/\d{1,6}$/)?.[0] ?? ''
        const prefix = w.name.slice(0, w.name.length - suffix.length).trimEnd()
        const title = [
          w.name,
          w.group,
          watch,
          w.address,
          native !== undefined ? `${native} ${chain.unit}` : '',
          asset !== undefined ? `${asset} ${token}` : '',
        ]
          .filter(Boolean)
          .join('\n')
        return (
          <div className={'walletCell' + (on ? ' chosen' : '')} key={w.address}>
            <button
              role="checkbox"
              aria-checked={on}
              aria-label={`${w.name} · ${short(w.address, 5)} ${watch}`}
              aria-description={title}
              aria-disabled={!on && limited}
              data-position={start + i}
              className="cellPick"
              title={title}
              onKeyDown={(e) => navigate(e, start + i)}
              onClick={(e) => toggle(w, e.shiftKey)}
            >
              <span className="cellName labelWrap">
                {on ? (
                  <Check size={12} strokeWidth={3} />
                ) : w.watch ? (
                  <Eye size={12} />
                ) : w.pinned ? (
                  <Pin size={11} fill="currentColor" />
                ) : (
                  <i />
                )}
                <strong>
                  <span>{prefix === 'Wallet' && suffix && density === 'dense' ? 'W' : prefix}</span>
                  {suffix && ` ${suffix}`}
                </strong>
                {holding && token && !table && <code>{w.address.slice(density === 'dense' ? -3 : -4)}</code>}
                {on && w.watch && <Eye size={11} />}
              </span>
              {(density === 'wide' || !holding) && (
                <span className="cellInfo">
                  <code>{short(w.address, density === 'wide' ? 5 : 3)}</code>
                  <span>{w.group}</span>
                </span>
              )}
              {holding && (
                <span className="cellFunds">
                  <span
                    className={'nativeNumber' + (native === '0' ? ' noGas' : '')}
                    title={native === undefined ? undefined : `${native} ${chain.unit}`}
                  >
                    {native === undefined && funds.pending(w.address) ? '…' : brief(native, digits)}
                  </span>
                  {token || table ? (
                    <span
                      className="assetNumber"
                      title={asset === undefined ? undefined : `${asset} ${token}`}
                    >
                      {token && asset === undefined && funds.pending(w.address) ? '…' : brief(asset, digits)}
                    </span>
                  ) : (
                    <code>{short(w.address, 3)}</code>
                  )}
                </span>
              )}
            </button>
            <button
              className="cellMore"
              aria-label={`${tr('Wallet actions', 'Thao tác ví')} · ${w.name}`}
              title={tr('Address, balances and actions', 'Địa chỉ, số dư và thao tác')}
              onClick={() => inspect(w)}
            >
              {table ? <EllipsisVertical size={15} /> : <Ellipsis size={14} />}
            </button>
          </div>
        )
      }),
    [
      rows,
      start,
      end,
      selected,
      funds,
      token,
      chain.unit,
      tr,
      density,
      limited,
      navigate,
      toggle,
      inspect,
      table,
      balances,
      digits,
    ],
  )
  return (
    <>
      {balances && (
        <div
          className={'matrixHeads ' + density}
          style={{ gridTemplateColumns: tracks, width: width || '100%' }}
        >
          {Array.from({ length: columns }, (_, i) => (
            <div key={i} className="balanceColumns">
              {table && <span>{tr('Wallet', 'Ví')}</span>}
              <button
                className="nativeNumber"
                disabled={!funds.count || funds.loading}
                title={`${tr('Native balance', 'Số dư coin gốc')} · ${chain.unit}`}
                onClick={() => order(sort === 'nativeDesc' ? 'nativeAsc' : 'nativeDesc')}
              >
                <span>{chain.unit}</span>
                {sort.startsWith('native') ? sort === 'nativeDesc' ? '↓' : '↑' : <ArrowDownUp size={11} />}
              </button>
              {token || table ? (
                <button
                  className="assetNumber"
                  disabled={!token || !funds.count || funds.loading}
                  title={
                    token ? `${token} · ${funds.token}` : tr('Choose a token above', 'Chọn token ở phía trên')
                  }
                  onClick={() => order(sort === 'token' ? 'tokenAsc' : 'token')}
                >
                  <span>{token || 'Token'}</span>
                  {sort.startsWith('token') ? sort === 'token' ? '↓' : '↑' : <ArrowDownUp size={11} />}
                </button>
              ) : (
                <span>{tr('Address', 'Địa chỉ')}</span>
              )}
            </div>
          ))}
        </div>
      )}
      <div
        className="matrixScroll"
        ref={ref}
        onScroll={(e) => {
          const y = e.currentTarget.scrollTop
          resize((prev) => (prev.top === y ? prev : { ...prev, top: y }))
        }}
      >
        {!rows.length ? (
          <div className="matrixEmpty">
            {tr('No matching wallets.', 'Không có ví phù hợp.')}{' '}
            <button className="link" onClick={reset}>
              {tr('Reset filters', 'Xóa bộ lọc')}
            </button>
          </div>
        ) : (
          <div
            className={'matrix ' + density}
            style={{
              height: count * step,
              paddingTop: (start / columns) * step,
              gridTemplateColumns: `repeat(${columns},minmax(0,1fr))`,
              gridAutoRows: step,
            }}
          >
            {cells}
          </div>
        )}
      </div>
      <div className="matrixFoot">
        <button disabled={!rows.length} onClick={() => jump(0)} aria-label={tr('First wallet', 'Ví đầu')}>
          <ChevronFirst size={15} />
        </button>
        <span>
          {rows.length ? first * columns + 1 : 0}–{Math.min(rows.length, last * columns)} / {rows.length}
        </span>
        <button
          disabled={!rows.length}
          onClick={() => jump(rows.length - 1)}
          aria-label={tr('Last wallet', 'Ví cuối')}
        >
          <ChevronLast size={15} />
        </button>
        <span className="matrixTip">
          {tr('Shift + click to select a range', 'Shift + nhấp để chọn một dải ví')}
        </span>
        <span>{tr('•••  Wallet actions', '•••  Thao tác ví')}</span>
      </div>
    </>
  )
}
