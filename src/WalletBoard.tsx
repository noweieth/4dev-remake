import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Download,
  EyeOff,
  FolderInput,
  LayoutGrid,
  List,
  Maximize2,
  Pin,
  PinOff,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react'
import { request } from './client'
import { explorer, searchKey, type Wallet } from './model'
import { CopyButton, Dialog, Field, Form, Submit, text, useHub, usePref } from './ui'
import { LiveControl, total, useBalances, type BoardBalances } from './Balances'
import { BalanceToken } from './BalanceToken'
import WalletMatrix, { brief, type Density } from './WalletMatrix'
import './board.css'

export function useBoardMode(view: 'wallets' | 'trade', count: number) {
  const [mode, setMode] = usePref('walletLayout.' + view, 'auto')
  return {
    board: count > 0 && (mode === 'grid' || (mode === 'auto' && count >= 10)),
    grid: () => setMode('grid'),
    list: () => setMode('list'),
  }
}

export function GridButton({ show }: { show: () => void }) {
  const { tr } = useHub()
  return (
    <button
      className="secondary gridButton"
      aria-label={tr('Wallet grid', 'Lưới ví')}
      title={tr('Wallet grid', 'Lưới ví')}
      onClick={show}
    >
      <LayoutGrid size={16} />
      <span>{tr('Grid', 'Lưới ví')}</span>
    </button>
  )
}

export function WalletOverview({ list }: { list: () => void }) {
  const { wallets } = useHub()
  const funds = useBalances()
  const [picked, select] = useState<string[]>([])
  const existing = useMemo(() => new Set(wallets.map((w) => w.address)), [wallets])
  useEffect(() => {
    select((prev) => (prev.some((a) => !existing.has(a)) ? prev.filter((a) => existing.has(a)) : prev))
  }, [existing])
  return (
    <main className="page workspace walletOverview">
      <WalletBoard
        wallets={wallets}
        selected={picked.filter((a) => existing.has(a))}
        select={select}
        funds={funds}
        list={list}
      />
    </main>
  )
}

type Desk = {
  token: string
  chooseToken: (address: string, name?: string) => void
  focus: boolean
  expand: (value: boolean) => void
  onHidden: (n: number) => void
  single: (address: string, side: 'buy' | 'sell') => void
}
type BoardProps = {
  wallets: Wallet[]
  selected: string[]
  select: (addresses: string[]) => void
  funds: BoardBalances
  list: () => void
  desk?: Desk
}
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

export function WalletBoard({ wallets, selected, select, funds, list, desk }: BoardProps) {
  const { tr, open, chain, account, tradeWallets, setAccount, notify, clearNotice, busy } = useHub()
  const [query, search] = useState(''),
    [group, filter] = useState(''),
    [status, setStatus] = useState('all'),
    [sort, order] = useState('pinned')
  const [prefDensity, setDensity] = usePref<Density>('walletDensity', 'table')
  const density = ['compact', 'dense', 'wide'].includes(prefDensity) ? prefDensity : 'table'
  const [only, setOnly] = useState(false)
  const [detail, inspect] = useState<Wallet>(),
    [edit, organize] = useState<'group' | 'pin'>()
  const anchor = useRef<string>('')
  const token = desk?.token || funds.symbol
  const groups = useMemo(
    () => Array.from(new Set(wallets.map((w) => w.group).filter(Boolean))).sort(byName.compare),
    [wallets],
  )
  const indexed = useMemo(
    () =>
      wallets.map((w) => ({
        w,
        name: searchKey(w.name),
        groupName: searchKey(w.group),
        address: w.address.toLowerCase(),
      })),
    [wallets],
  )
  const chosen = new Set(selected)
  const selection = wallets.filter((w) => chosen.has(w.address))
  const hasWatch = selection.some((w) => w.watch)
  const allPinned = selection.every((w) => w.pinned)
  const { native, asset, loading, count } = funds
  const term = searchKey(query)
  const tokenFilter = ['token', 'noToken', 'stranded', 'both'].includes(status)
  const fundFilter = ['gas', 'empty'].includes(status) || tokenFilter
  const activeStatus = fundFilter && (!count || (tokenFilter && !token)) ? 'all' : status
  const activeOrder =
    (sort.startsWith('native') || sort.startsWith('token')) &&
    (!count || (sort.startsWith('token') && !token))
      ? 'pinned'
      : sort
  const rows = indexed
    .filter(({ w, name, groupName, address }) => {
      if (
        (group && group !== w.group) ||
        (only && !chosen.has(w.address)) ||
        // Match within one field. A digit in an address must not complete a wallet name.
        (term && !name.includes(term) && !groupName.includes(term) && !address.includes(term))
      )
        return false
      switch (activeStatus) {
        case 'watch':
          return w.watch
        case 'sign':
          return !w.watch
        case 'pinned':
          return w.pinned
        case 'ungrouped':
          return !w.group
        case 'gas':
          return (native?.raw.get(w.address) ?? 0n) > 0n
        case 'empty':
          return native?.raw.get(w.address) === 0n
        case 'token':
          return (asset?.raw.get(w.address) ?? 0n) > 0n
        case 'noToken':
          return asset.raw.get(w.address) === 0n
        case 'stranded':
          return native.raw.get(w.address) === 0n && (asset.raw.get(w.address) ?? 0n) > 0n
        case 'both':
          return (native.raw.get(w.address) ?? 0n) > 0n && (asset.raw.get(w.address) ?? 0n) > 0n
        default:
          return true
      }
    })
    .map(({ w }) => w)
    .sort((a, b) => {
      if (activeOrder === 'pinned') return Number(b.pinned) - Number(a.pinned)
      if (activeOrder === 'name') return byName.compare(a.name, b.name)
      const values = activeOrder.startsWith('token') ? asset.raw : native.raw
      const x = values?.get(a.address),
        y = values?.get(b.address)
      if (x === y) return 0
      if (x === undefined || y === undefined) return x === undefined ? 1 : -1
      return (x < y ? 1 : -1) * (activeOrder.endsWith('Asc') ? -1 : 1)
    })
  const shownPicked = rows.reduce((n, w) => n + Number(chosen.has(w.address)), 0)
  const hidden = chosen.size - shownPicked
  const limit = desk ? 20 : wallets.length
  const remaining = limit - chosen.size
  const addCount = Math.min(remaining, rows.length - shownPicked)
  const resetKey = JSON.stringify([group, query, only, activeStatus, activeOrder, density])
  const onHidden = desk?.onHidden
  useEffect(() => {
    onHidden?.(hidden)
  }, [onHidden, hidden])
  useEffect(() => {
    if (!selected.length) setOnly(false)
  }, [selected.length])
  useEffect(() => {
    anchor.current = ''
  }, [resetKey])
  useEffect(() => {
    if (group && !groups.includes(group)) filter('')
  }, [groups, group])
  useEffect(() => {
    if (status !== activeStatus) setStatus(activeStatus)
    if (sort !== activeOrder) order(activeOrder)
  }, [status, sort, activeStatus, activeOrder])
  const reset = () => {
    filter('')
    search('')
    setStatus('all')
    setOnly(false)
  }
  const update = (next: Set<string>) => {
    if (next.size > limit) {
      notify(tr('Choose up to 20 wallets per order.', 'Mỗi lệnh chọn tối đa 20 ví.'))
      return
    }
    select([...next])
    if (!next.size) setOnly(false)
  }
  const toggle = (w: Wallet, range: boolean) => {
    const next = new Set(chosen),
      from = range ? rows.findIndex((x) => x.address === anchor.current) : -1,
      to = rows.indexOf(w)
    const targets = from < 0 ? [w] : rows.slice(Math.min(from, to), Math.max(from, to) + 1)
    for (const target of targets) {
      if (chosen.has(w.address)) next.delete(target.address)
      else next.add(target.address)
    }
    if (next.size <= limit) anchor.current = w.address
    update(next)
  }
  const pickMatches = () => {
    const next = new Set(chosen)
    for (const w of rows) {
      if (next.size === limit) break
      next.add(w.address)
    }
    anchor.current = ''
    update(next)
  }
  const begin = (side: 'buy' | 'sell', addresses: string[]) => {
    inspect(undefined)
    if (desk) desk.single(addresses[0], side)
    else tradeWallets(addresses, side, funds.token)
  }
  const totals = selection.length ? selection : rows
  const coinTotal = total(totals, native),
    tokenTotal = total(totals, asset)
  const showFiltered =
    selection.length > 0 && rows.length > 0 && (rows.length !== selection.length || hidden > 0)
  const filteredCoin = showFiltered ? total(rows, native) : undefined
  const filteredToken = showFiltered ? total(rows, asset) : undefined
  const { loaded } = funds
  const failed = funds.error
  const invalidOrder = hasWatch || selected.length > 20
  const close = () => {
    inspect(undefined)
    organize(undefined)
    clearNotice()
  }
  const dismissDesk = () => desk?.expand(false)
  return (
    <>
      <section className="walletBoard" inert={busy} aria-label={tr('Wallet grid', 'Lưới ví')}>
        <div className="boardHead">
          <h2>
            <LayoutGrid size={18} />
            {tr('Wallets', 'Ví')} <span>{wallets.length}</span>
          </h2>
          <BalanceToken choose={desk?.chooseToken} label={token} />
          <div className="boardActions">
            {!desk && (
              <>
                <button className="boardTool" onClick={() => open('send')}>
                  <ArrowUpRight size={15} />
                  {tr('Multi Sender', 'Gửi hàng loạt')}
                </button>
                <button className="boardTool" onClick={() => open('collect')}>
                  <ArrowDownLeft size={15} />
                  {tr('Multi Collect', 'Gom tài sản')}
                </button>
              </>
            )}
            <button
              className={!account?.backedUp ? 'needsBackup' : ''}
              aria-label={tr('Backup', 'Sao lưu')}
              title={
                account?.backedUp
                  ? tr('Backup', 'Sao lưu')
                  : tr('Back up recent changes', 'Hãy sao lưu các thay đổi mới')
              }
              onClick={() => open('backup')}
            >
              <Download size={15} />
              <span>{tr('Backup', 'Sao lưu')}</span>
            </button>
            <button
              title={tr('Import', 'Nhập ví')}
              aria-label={tr('Import', 'Nhập ví')}
              onClick={() => open('import')}
            >
              <Upload size={15} />
              <span>{tr('Import', 'Nhập ví')}</span>
            </button>
            <button
              title={tr('Generate', 'Tạo ví')}
              aria-label={tr('Generate', 'Tạo ví')}
              onClick={() => open('generate')}
            >
              <Plus size={16} />
              <span>{tr('Generate', 'Tạo ví')}</span>
            </button>
            <button
              className="boardList"
              aria-label={tr('List view', 'Dạng danh sách')}
              title={tr('List view', 'Dạng danh sách')}
              onClick={list}
            >
              <List size={16} />
              <span>{tr('List', 'Danh sách')}</span>
            </button>
            {desk &&
              (desk.focus ? (
                <button className="boardDone" onClick={dismissDesk}>
                  <Check size={15} />
                  {tr('Done', 'Xong')}
                </button>
              ) : (
                <button
                  title={tr('Expand grid', 'Mở rộng lưới')}
                  aria-label={tr('Expand grid', 'Mở rộng lưới')}
                  onClick={() => desk.expand(true)}
                >
                  <Maximize2 size={15} />
                </button>
              ))}
          </div>
        </div>
        <div className="boardFilters">
          <div className="boardSearch">
            <Search size={15} />
            <input
              type="search"
              aria-label={tr('Find wallets', 'Tìm ví')}
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder={tr('Name, group, address', 'Tên, nhóm, địa chỉ')}
            />
            {query && (
              <button aria-label={tr('Clear search', 'Xóa tìm kiếm')} onClick={() => search('')}>
                <X size={14} />
              </button>
            )}
          </div>
          <select
            aria-label={tr('Wallet group', 'Nhóm ví')}
            value={group}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">{tr('All groups', 'Mọi nhóm')}</option>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <select
            aria-label={tr('Filter wallets', 'Lọc ví')}
            value={activeStatus}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">{tr('All wallets', 'Tất cả ví')}</option>
            <option value="pinned">{tr('Pinned', 'Đã ghim')}</option>
            <option value="ungrouped">{tr('Ungrouped', 'Chưa có nhóm')}</option>
            {!desk && (
              <>
                <option value="sign">{tr('Signing wallets', 'Ví có khóa')}</option>
                <option value="watch">{tr('Watch only', 'Theo dõi')}</option>
              </>
            )}
            <option disabled={!count || loading} value="gas">
              {chain.unit} &gt; 0
            </option>
            <option disabled={!count || loading} value="empty">
              {chain.unit} = 0
            </option>
            {token && (
              <>
                <option disabled={!count || loading} value="token">
                  {token} &gt; 0
                </option>
                <option disabled={!count || loading} value="noToken">
                  {token} = 0
                </option>
                <option disabled={!count || loading} value="both">
                  {tr('Both balances positive', 'Có cả hai tài sản')}
                </option>
                <option disabled={!count || loading} value="stranded">
                  {tr(`Has token, no ${chain.unit}`, `Có token, hết ${chain.unit}`)}
                </option>
              </>
            )}
          </select>
          <select
            aria-label={tr('Sort wallets', 'Sắp xếp ví')}
            value={activeOrder}
            onChange={(e) => order(e.target.value)}
          >
            <option value="pinned">{tr('Pinned first', 'Ghim trước')}</option>
            <option value="name">{tr('Name A–Z', 'Tên A–Z')}</option>
            <option disabled={!count || loading} value="nativeDesc">
              {chain.unit} ↓
            </option>
            <option disabled={!count || loading} value="nativeAsc">
              {chain.unit} ↑
            </option>
            {token && (
              <>
                <option disabled={!count || loading} value="token">
                  {token} ↓
                </option>
                <option disabled={!count || loading} value="tokenAsc">
                  {token} ↑
                </option>
              </>
            )}
          </select>
          <select
            aria-label={tr('Grid density', 'Mật độ lưới')}
            value={density}
            onChange={(e) => setDensity(e.target.value as Density)}
          >
            <option value="table">{tr('Balances', 'Bảng số dư')}</option>
            <option value="wide">{tr('Detailed', 'Chi tiết')}</option>
            <option value="compact">{tr('Compact', 'Gọn')}</option>
            <option value="dense">{tr('Extra dense', 'Siêu gọn')}</option>
          </select>
          <button
            className="boardRefresh"
            title={tr('Query RPC for the filtered wallets', 'Tra cứu qua RPC các ví khớp bộ lọc')}
            disabled={!rows.length || loading}
            onClick={() => void funds.refresh(rows)}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            {loading
              ? `${loaded}/${count}`
              : `${count ? tr('Refresh', 'Cập nhật') : tr('Fetch balances', 'Tải số dư')} · ${rows.length}`}
          </button>
        </div>
        <div className="boardSelection">
          <button disabled={!addCount} onClick={pickMatches}>
            {desk && !remaining
              ? tr('20 max', 'Đủ 20 ví')
              : desk && rows.length - shownPicked > remaining
                ? tr(`Add first ${addCount}`, `Thêm ${addCount} ví đầu`)
                : tr('Select all', 'Chọn tất cả')}
          </button>
          <button
            className="selectedOnly"
            aria-pressed={only}
            disabled={!chosen.size}
            onClick={() => {
              if (!only) reset()
              setOnly(!only)
            }}
            title={tr('Show only selected wallets', 'Chỉ hiện ví đã chọn')}
          >
            {tr('Selected', 'Đã chọn')} · {chosen.size}
            {desk && '/20'}
          </button>
          {hidden > 0 && (
            <span className="gold">
              {hidden} {tr('hidden', 'đang ẩn')}
            </span>
          )}
          <button
            disabled={!chosen.size}
            onClick={() => {
              anchor.current = ''
              update(new Set())
            }}
          >
            {tr('Clear', 'Bỏ chọn')}
          </button>
          <div className="boardBulk">
            <button
              disabled={!chosen.size}
              onClick={() => {
                clearNotice()
                organize('group')
              }}
            >
              <FolderInput size={14} />
              {tr('Group', 'Xếp nhóm')}
            </button>
            <button
              disabled={!chosen.size}
              onClick={() => {
                clearNotice()
                organize('pin')
              }}
            >
              {chosen.size && allPinned ? (
                <>
                  <PinOff size={14} />
                  {tr('Unpin', 'Bỏ ghim')}
                </>
              ) : (
                <>
                  <Pin size={14} />
                  {tr('Pin', 'Ghim')}
                </>
              )}
            </button>
            {!desk &&
              (invalidOrder ? (
                <span className="gold">
                  {hasWatch
                    ? tr('Includes watch-only', 'Có ví theo dõi')
                    : tr('Trade: max 20', 'Giao dịch: tối đa 20 ví')}
                </span>
              ) : (
                <>
                  <button className="miniBuy" disabled={!chosen.size} onClick={() => begin('buy', selected)}>
                    {tr('Buy', 'Mua')}
                  </button>
                  <button
                    className="miniSell"
                    disabled={!chosen.size}
                    onClick={() => begin('sell', selected)}
                  >
                    {tr('Sell', 'Bán')}
                  </button>
                </>
              ))}
          </div>
        </div>
        {!!count && (
          <div className="boardTotals">
            <span>
              {selection.length ? tr('Selected', 'Đã chọn') : tr('Filtered', 'Đã lọc')} · {totals.length}
            </span>
            <b title={coinTotal}>
              {coinTotal && coinTotal.length > 16 ? `≈ ${brief(coinTotal)}` : (coinTotal ?? '—')} {chain.unit}
            </b>
            {token && (
              <b className="assetNumber" title={tokenTotal}>
                {tokenTotal && tokenTotal.length > 16 ? `≈ ${brief(tokenTotal)}` : (tokenTotal ?? '—')}{' '}
                {token}
              </b>
            )}
            {showFiltered && (
              <span className="filterSums">
                {tr('Filtered', 'Đã lọc')} · {rows.length}
                <span title={filteredCoin} className="nativeNumber">
                  {brief(filteredCoin, 10)} {chain.unit}
                </span>
                {token && (
                  <span title={filteredToken}>
                    {brief(filteredToken, 10)} {token}
                  </span>
                )}
              </span>
            )}
            <span className="boardTime" aria-live="polite">
              {failed && !loading ? (
                <button className="gold retryScope" title={failed} onClick={funds.retry}>
                  {tr('Incomplete · retry', 'Thiếu số dư · Thử lại')}
                </button>
              ) : !loading && funds.time ? (
                new Date(funds.time).toLocaleTimeString()
              ) : (
                tr('Loading…', 'Đang tải…')
              )}{' '}
              · {loaded}/{count}
            </span>
            <LiveControl funds={funds} />
            <button
              className="stopBalances"
              aria-label={loading ? tr('Cancel', 'Hủy') : tr('Hide', 'Ẩn số dư')}
              title={loading ? tr('Cancel', 'Hủy') : tr('Hide', 'Ẩn số dư')}
              onClick={funds.stop}
            >
              <EyeOff size={14} />
              <span>{loading ? tr('Cancel', 'Hủy') : tr('Hide', 'Ẩn số dư')}</span>
            </button>
          </div>
        )}
        <WalletMatrix
          sort={activeOrder}
          order={order}
          rows={rows}
          selected={chosen}
          toggle={toggle}
          inspect={(w) => {
            clearNotice()
            inspect(w)
          }}
          funds={funds}
          token={token}
          density={density}
          resetKey={resetKey}
          reset={reset}
          limited={remaining === 0}
        />
      </section>
      {edit && (
        <Dialog
          title={
            edit === 'group' ? tr('Organize wallets', 'Xếp nhóm ví') : tr('Change pins', 'Chỉnh ghim ví')
          }
          onDismiss={close}
        >
          <Form
            submit={async (f) => {
              const change = edit === 'group' ? { group: text(f, 'group').trim() } : { pinned: !allPinned }
              setAccount(await request('organize', { addresses: selected, change }))
              close()
              reset()
              notify(`${tr('Updated', 'Đã cập nhật')} · ${selected.length} ${tr('wallets', 'ví')}`)
            }}
          >
            <b>
              {selection.length} {tr('wallets selected', 'ví đã chọn')}
              {hidden > 0 && ` · ${hidden} ${tr('hidden', 'đang ẩn')}`}
            </b>
            <div className="organizePreview">
              {selection.slice(0, 8).map((w) => (
                <div key={w.address}>
                  {w.name} · {w.address.slice(-6)}
                </div>
              ))}
              {selection.length > 8 && `+ ${selection.length - 8}`}
            </div>
            {edit === 'group' ? (
              <Field
                title={tr('New or existing group', 'Nhóm có sẵn hoặc nhóm mới')}
                hint={tr('Leave blank to remove from groups.', 'Để trống để gỡ khỏi nhóm.')}
              >
                <input name="group" autoFocus list="groupChoices" maxLength={30} />
                <datalist id="groupChoices">
                  {groups.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </datalist>
              </Field>
            ) : (
              <p>
                {allPinned
                  ? tr('Unpin all selected wallets?', 'Bỏ ghim tất cả ví đã chọn?')
                  : tr(
                      'Pin the selected wallets to the top of your list?',
                      'Ghim các ví đã chọn lên đầu danh sách?',
                    )}
              </p>
            )}
            <Submit>{tr('Apply changes', 'Lưu thay đổi')}</Submit>
          </Form>
        </Dialog>
      )}
      {detail && (
        <Dialog title={tr('Wallet actions', 'Thao tác ví')} onDismiss={close}>
          <div className="stack boardDetail">
            <strong>
              {[detail.name, detail.group, detail.watch ? tr('Watch only', 'Theo dõi') : '']
                .filter(Boolean)
                .join(' · ')}
            </strong>
            <div className="row">
              <a
                className="mono break flex"
                href={explorer(chain, detail.address)}
                target="_blank"
                rel="noreferrer"
              >
                {detail.address} ↗
              </a>
              <CopyButton text={detail.address} />
            </div>
            <div className="reviewTotals">
              <div>
                <small>{chain.unit}</small>
                <b>{native?.values.get(detail.address) ?? '—'}</b>
              </div>
              {token && (
                <div>
                  <small>{token}</small>
                  <b>{asset?.values.get(detail.address) ?? '—'}</b>
                </div>
              )}
            </div>
            <div className="row">
              {!detail.watch && (
                <>
                  <button className="miniBuy" onClick={() => begin('buy', [detail.address])}>
                    {tr('Buy', 'Mua')}
                  </button>
                  <button className="miniSell" onClick={() => begin('sell', [detail.address])}>
                    {tr('Sell', 'Bán')}
                  </button>
                  <button
                    className="secondary"
                    onClick={() => {
                      close()
                      open('send', detail)
                    }}
                  >
                    <ArrowUpRight size={15} />
                    {tr('Send', 'Gửi')}
                  </button>
                </>
              )}
              <button
                className="secondary"
                onClick={() => {
                  close()
                  open('receive', detail)
                }}
              >
                <QrCode size={15} />
                {tr('Receive', 'Nhận')}
              </button>
              <button
                className="secondary"
                onClick={() => {
                  close()
                  open('edit', detail)
                }}
              >
                {tr('Wallet details', 'Chi tiết ví')}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  )
}
