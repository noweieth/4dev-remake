import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRightLeft,
  ArrowDownRight,
  CircleHelp,
  LoaderCircle,
  LockKeyhole,
  Plus,
  RefreshCw,
  Users,
  ChevronRight,
  Wallet as WalletIcon,
  ArrowUpRight,
  Layers,
  FolderKey,
  History,
  Settings2,
  LockKeyholeOpen,
  Landmark,
  ShieldCheck,
  LayoutGrid,
  ChartCandlestick,
} from 'lucide-react'
import { request } from './client'
import { type Review, type Swap, chains, short, units, explorer, searchKey } from './model'
import { ChainIcon, Dialog, useHub } from './ui'
import { TokenField, isSymbol } from './TokenField'
import { knownSymbol, popular, tokenLabel, useBalances, LiveControl } from './Balances'
import { GridButton, WalletBoard, useBoardMode } from './WalletBoard'
import { brief } from './WalletMatrix'
import { buyAmounts, percentTotal } from './order'
import { normalize } from './address'
import { Market, Connection, useMarket } from './Market'
import { Confirm } from './Transactions'
import { ToolArt } from './Art'
import './trade.css'

type Side = Swap['side']
const markets: Record<string, string> = {
  solana: 'Raydium AMM v4 / CPMM',
  ethereum: 'Uniswap V2',
  bsc: 'PancakeSwap V2',
  arbitrum: 'Uniswap V2',
  base: 'Uniswap V2',
  robinhood: 'Uniswap V2',
}

export default function Trade({
  initial,
}: {
  initial?: { addresses?: string[]; token: string; side: Side }
}) {
  const { tr, chain, endpoint, open, account, wallets, busy, run, exists, changeChain, clearNotice } =
    useHub()
  const supported = !!markets[chain.id],
    sol = chain.family === 'sol',
    native = chain.unit
  const [side, setSide] = useState<Side>(initial?.side || 'buy'),
    buy = side === 'buy'
  const [slip, slippage] = useState('1')
  const funds = useBalances()
  const { token, last } = funds
  const [draft, edit] = useState(initial?.token || token || last)
  const { pair, loading, refresh: refreshPrice } = useMarket(draft.trim() === token ? token : '')
  const [picked, select] = useState<string[]>(initial?.addresses || [])
  const [names, search] = useState(''),
    [group, filter] = useState('')
  const [split, setSplit] = useState(false),
    [budget, editBudget] = useState('')
  const [showSelection, setShowSelection] = useState(false)
  const [amount, editBuy] = useState(''),
    [qty, editSell] = useState(''),
    [percent, editPct] = useState('25'),
    [usePct, setPct] = useState(true)
  const [review, setReview] = useState<Review>(),
    [page, showPage] = useState(0)
  const [expanded, expand] = useState(false)
  const input = useRef<HTMLInputElement>(null),
    amountField = useRef<HTMLInputElement>(null)
  const signers = useMemo(
      () => wallets.filter((w) => !w.watch).sort((a, b) => Number(b.pinned) - Number(a.pinned)),
      [wallets],
    ),
    walletKey = signers.map((w) => w.address).join(',')
  const mode = useBoardMode('trade', signers.length),
    board = mode.board && supported
  const [focus, setFocus] = useState(false),
    [gridHidden, setGridHidden] = useState(0)
  const focusBoard = (value: boolean) => {
    setFocus(value)
    window.scrollTo({ top: 0 })
  }
  const current = draft.trim() === token
  const selected = signers.filter((w) => picked.includes(w.address)).map((w) => w.address)
  const visible = board
    ? []
    : signers.filter(
        (w) =>
          (!group || w.group === group) &&
          searchKey(`${w.name} ${w.group} ${w.address}`).includes(searchKey(names)),
      )
  const displayed = visible.slice(page * 20, (page + 1) * 20)
  const presets = sol
    ? ['0.1', '0.25', '0.5', '1', '2']
    : native === 'BNB'
      ? ['0.01', '0.05', '0.1', '0.2', '0.5']
      : ['0.001', '0.005', '0.01', '0.05', '0.1']
  const value = buy ? (split ? budget : amount) : usePct ? percent : qty
  const editAmount = buy ? (split ? editBudget : editBuy) : usePct ? editPct : editSell
  const known = knownSymbol(chain.id, token)
  const symbol =
    (current && token && (known || tokenLabel(pair?.baseToken.symbol) || funds.symbol)) || 'Token'
  useEffect(() => {
    if (current && token && !known && pair && symbol !== funds.symbol) funds.choose(token, symbol)
  }, [current, token, known, symbol, pair, funds.symbol])
  const refreshList = () =>
    funds.refresh([...displayed, ...signers.filter((w) => selected.includes(w.address))])
  const numbers = funds.native.values,
    tokens = current ? funds.asset.values : new Map<string, string>()
  const assetDecimals = current ? funds.asset.decimals : undefined
  const funded = displayed.filter(
    (w) =>
      (funds.native.raw.get(w.address) ?? 0n) > 0n &&
      (buy || (current && (funds.asset.raw.get(w.address) ?? 0n) > 0n)),
  )
  const allOnPage = displayed.length > 0 && displayed.every((w) => selected.includes(w.address))
  const hiddenCount = board
    ? gridHidden
    : selected.filter((a) => !displayed.some((w) => w.address === a)).length
  function chooseToken(next: string, name?: string) {
    edit(next)
    funds.choose(next, name)
    if (token && token !== next) editSell('')
    clearNotice()
  }
  useEffect(() => {
    if (picked.length !== selected.length) select(selected)
    else if (signers.length && !selected.length && !board) select([signers[0].address])
  }, [walletKey])
  useEffect(() => {
    if (!focus || !board) return
    const escape = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !document.querySelector('dialog[open]') &&
        !(e.target instanceof HTMLInputElement)
      )
        focusBoard(false)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [focus, board])
  const validate = (direction: Side, count: number) => {
    if (!count) return tr('Select at least one wallet.', 'Chọn ít nhất một ví.')
    const buying = direction === 'buy',
      size = buying ? (split ? budget : amount) : usePct ? percent : qty
    if (!size) return tr('Enter an amount or use a preset.', 'Nhập số lượng hoặc chọn mức có sẵn.')
    try {
      if (buying) buyAmounts(size, count, chain.decimals, split)
      else if (usePct) {
        if (units(size, 2) > 10000n) throw Error()
      } else units(size, assetDecimals ?? 36)
    } catch {
      return !buying && usePct
        ? tr('Enter 0.01–100%.', 'Nhập từ 0,01 đến 100%.')
        : tr('Check the amount and decimal places.', 'Kiểm tra số tiền và số chữ số thập phân.')
    }
    try {
      if (units(slip, 2) > 1000n) throw Error()
    } catch {
      return tr('Slippage must be 0.01–10%.', 'Độ trượt giá phải từ 0,01 đến 10%.')
    }
    return ''
  }
  const prepare = async (direction: Side, addresses: string[]) => {
    clearNotice()
    setSide(direction)
    if (!draft.trim() || isSymbol(draft)) {
      input.current?.select()
      if (isSymbol(draft)) input.current?.form?.requestSubmit()
      else throw Error(tr('Paste a token address first.', 'Dán địa chỉ token trước.'))
      return
    }
    const reason = validate(direction, addresses.length)
    if (reason) {
      amountField.current?.focus()
      throw Error(reason)
    }
    const isPct = direction === 'sell' && usePct
    const size = direction === 'buy' ? (split ? budget : amount) : usePct ? percent : qty
    const asset = await normalize(draft, chain.family)
    if (!current && token && asset !== token && direction === 'sell' && !usePct) {
      chooseToken(asset)
      throw Error(tr('Enter the amount for the new token.', 'Nhập lại số lượng cho token mới.'))
    }
    chooseToken(asset)
    const amounts =
      direction === 'buy'
        ? buyAmounts(size, addresses.length, chain.decimals, split).amounts
        : addresses.map(() => (isPct ? '' : size))
    const args: Swap = {
      side: direction,
      token: asset,
      slippage: Number(units(slip, 2)),
      percent: isPct ? Number(units(size, 2)) : undefined,
    }
    const next = await request('prepare', {
      network: chain.id,
      rpc: endpoint,
      token: '',
      swap: args,
      transfers: addresses.map((from, i) => ({ from, to: '', amount: amounts[i] })),
    })
    setReview(next)
  }
  const back = () => {
    setReview(undefined)
    clearNotice()
  }
  const label = buy ? tr('Buy', 'Mua') : tr('Sell', 'Bán')
  const approving = review?.rows.some((r) => r.action === 'Approve' || r.action === 'Reset allowance')
  const issue = validate(side, selected.length)
  let orderTotal = '—',
    allocation: string[] = []
  try {
    if (selected.length && value) {
      if (!buy && usePct) {
        const holdings = selected.map((a) => tokens.get(a))
        orderTotal =
          assetDecimals !== undefined && holdings.every((v): v is string => v !== undefined)
            ? `${percentTotal(holdings, value, assetDecimals)} ${symbol}`
            : `${value}% × ${selected.length}`
      } else {
        const parts = buyAmounts(value, selected.length, buy ? chain.decimals : 36, buy && split)
        allocation = parts.amounts
        orderTotal = `${parts.total} ${buy ? native : symbol}`
      }
    }
  } catch {
    /* incomplete amount */
  }
  const shortfalls =
    board && !issue && !funds.loading
      ? selected.filter((address, i) => {
          const nativeAmount = funds.native.raw.get(address)
          if (nativeAmount === 0n) return true
          if (buy)
            return (
              nativeAmount !== undefined &&
              allocation[i] !== undefined &&
              nativeAmount <= units(allocation[i], chain.decimals)
            )
          const held = funds.asset.raw.get(address)
          if (!current || !token || held === undefined || assetDecimals === undefined) return false
          return usePct ? (held * units(percent, 2)) / 10000n === 0n : held < units(qty, assetDecimals)
        })
      : []
  const reviewLabel = !account
    ? exists
      ? tr('Unlock to trade', 'Mở khóa để giao dịch')
      : tr('Create vault to trade', 'Tạo kho ví để giao dịch')
    : !signers.length
      ? tr('Add your first wallet', 'Thêm ví đầu tiên')
      : !selected.length
        ? tr('Choose wallets', 'Chọn ví giao dịch')
        : !draft
          ? tr('Choose a token', 'Chọn token')
          : isSymbol(draft)
            ? tr('Find token', 'Tìm token')
            : !value
              ? tr('Enter amount', 'Nhập số lượng')
              : `${tr('Review', 'Kiểm tra lệnh')} ${label} · ${selected.length} ${tr(selected.length === 1 ? 'wallet' : 'wallets', 'ví')}`
  const latest = account?.history.filter((e) => e.chain === chain.id && e.action !== 'Send').slice(0, 4) || []
  const toggle = (address: string) =>
    select(picked.includes(address) ? selected.filter((x) => x !== address) : [...selected, address])
  const pickAll = () => {
    if (allOnPage) select(selected.filter((a) => !displayed.some((w) => w.address === a)))
    else select([...new Set([...selected, ...displayed.map((w) => w.address)])].slice(0, 20))
  }
  return (
    <main
      className={
        'page tradePage' +
        (!supported ? ' unsupported' : '') +
        (board ? ' boardTrade' : '') +
        (board && focus ? ' boardFocus' : '')
      }
    >
      {!supported ? (
        <div className="empty">
          <ArrowRightLeft />
          <h3>{tr('Choose a trading network', 'Chọn mạng giao dịch')}</h3>
          <p>
            {tr(
              'Transfers are available here. Switch to a network with a supported swap router.',
              'Mạng này hỗ trợ chuyển tiền. Chọn mạng có bộ định tuyến giao dịch.',
            )}
          </p>
          <div className="row">
            {chains
              .filter((c) => markets[c.id])
              .map((c) => (
                <button key={c.id} className="secondary" onClick={() => changeChain(c)}>
                  <ChainIcon chain={c} />
                  {c.name}
                </button>
              ))}
          </div>
        </div>
      ) : (
        <>
          <div className="deskCenter" inert={busy}>
            <div className="row spread intro">
              <h1>
                {tr('Trade tokens', 'Giao dịch token')}
                <i>_</i>
              </h1>
              <Connection />
            </div>
            <div className="marketSearch stack">
              <div className="chainPicker">
                {chains
                  .filter((c) => markets[c.id])
                  .map((c) => (
                    <button
                      key={c.id}
                      aria-pressed={c.id === chain.id}
                      disabled={busy}
                      onClick={() => {
                        if (c !== chain) changeChain(c)
                      }}
                    >
                      <ChainIcon chain={c} />
                      {c.name}
                    </button>
                  ))}
              </div>
              <TokenField
                input={input}
                draft={draft}
                token={token}
                edit={(v) => (v ? edit(v) : chooseToken(''))}
                choose={chooseToken}
                refresh={refreshPrice}
                symbol={symbol}
                loading={loading}
              />
              <div className="row suggestions">
                {popular[chain.id] && <small>{tr('Popular', 'Phổ biến')}</small>}
                {popular[chain.id]?.map(([name, addr]) => (
                  <button
                    key={addr}
                    aria-pressed={current && known === name}
                    onClick={() => run(async () => chooseToken(await normalize(addr, chain.family)))}
                  >
                    {name}
                  </button>
                ))}
                {last && last !== draft && (
                  <button onClick={() => run(async () => chooseToken(await normalize(last, chain.family)))}>
                    {tr('Recent', 'Gần đây')} · {short(last, 4)}
                  </button>
                )}
                {board && (
                  <button
                    className="marketShortcut"
                    onClick={() => document.querySelector('.deskRight')?.scrollIntoView({ block: 'start' })}
                  >
                    <ChartCandlestick size={14} />
                    {pair?.priceUsd && Number.isFinite(Number(pair.priceUsd))
                      ? `${token && current ? symbol : native} · $${Number(pair.priceUsd).toLocaleString('en-US', { maximumSignificantDigits: 5 })}`
                      : tr('Market', 'Thị trường')}{' '}
                    ↓
                  </button>
                )}
              </div>
            </div>
          </div>
          {board ? (
            <section id="tradeWallets" className="tradeGrid">
              <button className="openTradeGrid" disabled={busy} onClick={() => focusBoard(true)}>
                <LayoutGrid size={16} />
                {tr('Select wallets', 'Chọn ví')} · {selected.length}/{signers.length}
                <ChevronRight size={15} />
              </button>
              <WalletBoard
                wallets={signers}
                funds={funds}
                selected={selected}
                select={select}
                list={() => {
                  focusBoard(false)
                  expand(true)
                  mode.list()
                }}
                desk={{
                  token: current && token ? symbol : funds.symbol,
                  chooseToken,
                  focus,
                  expand: focusBoard,
                  onHidden: setGridHidden,
                  single: (address, direction) => {
                    select([address])
                    setSide(direction)
                    focusBoard(false)
                    requestAnimationFrame(() => (draft ? amountField : input).current?.focus())
                  },
                }}
              />
            </section>
          ) : (
            <section
              id="tradeWallets"
              className={'tradeWallets' + (expanded ? ' expanded' : '')}
              inert={busy}
            >
              <div className="row spread pad">
                <h3>
                  <WalletIcon size={19} /> {tr('Wallets', 'Ví')}{' '}
                  <small>
                    {selected.length}/{signers.length}
                  </small>
                </h3>
                <div className="row">
                  {!!signers.length && (
                    <button
                      className="link expandWallets"
                      aria-expanded={expanded}
                      onClick={() => expand(!expanded)}
                    >
                      {expanded ? tr('Done', 'Xong') : tr('Select wallets', 'Chọn ví')}
                    </button>
                  )}
                  {!!signers.length && (
                    <GridButton
                      show={() => {
                        mode.grid()
                        focusBoard(window.matchMedia('(max-width: 735px)').matches)
                      }}
                    />
                  )}
                  {!!signers.length && (
                    <button
                      className="quiet icon"
                      disabled={busy || funds.loading}
                      title={tr(
                        'Refresh balances for visible and selected wallets',
                        'Tải số dư các ví đang hiện và đã chọn',
                      )}
                      onClick={refreshList}
                    >
                      <RefreshCw className={funds.loading ? 'spin' : ''} size={16} />
                    </button>
                  )}
                  {account && (
                    <button
                      className="secondary"
                      aria-label={tr('Add wallet', 'Thêm ví')}
                      onClick={() => open('generate')}
                    >
                      <Plus size={15} />
                      <span>{tr('Add wallet', 'Thêm ví')}</span>
                    </button>
                  )}
                </div>
              </div>
              {!signers.length ? (
                <div className="empty">
                  <ToolArt tool="wallets" />
                  <h3>
                    {account
                      ? tr('Add a signing wallet', 'Thêm ví có khóa')
                      : tr('Trade with your own wallets', 'Giao dịch bằng ví của bạn')}
                  </h3>
                  <p>
                    {tr(
                      'Select up to 20 wallets per order. Review every transaction before signing.',
                      'Chọn tối đa 20 ví mỗi lệnh. Kiểm tra từng giao dịch trước khi ký.',
                    )}
                  </p>
                  <div className="row">
                    {account ? (
                      <>
                        <button className="primary" onClick={() => open('generate')}>
                          {tr('Generate wallets', 'Tạo ví')}
                        </button>
                        <button className="secondary" onClick={() => open('import')}>
                          {tr('Import', 'Nhập ví')}
                        </button>
                      </>
                    ) : (
                      <button className="secondary" onClick={() => open('vault')}>
                        <LockKeyhole size={16} />
                        {exists ? tr('Unlock vault', 'Mở khóa') : tr('Create vault', 'Tạo kho ví')}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className="selectedSummary">
                    {selected.length
                      ? signers
                          .filter((w) => picked.includes(w.address))
                          .map((w) => w.name)
                          .join(', ')
                      : tr('Select at least one wallet', 'Chọn ít nhất một ví')}
                  </div>
                  <div className="row tradeFilter">
                    <input
                      type="search"
                      className="flex"
                      placeholder={tr('Search wallets...', 'Tìm ví...')}
                      value={names}
                      onChange={(e) => {
                        search(e.target.value)
                        showPage(0)
                      }}
                    />
                    <select
                      aria-label="Wallet group"
                      value={group}
                      onChange={(e) => {
                        filter(e.target.value)
                        showPage(0)
                        select([])
                      }}
                    >
                      <option value="">{tr('All groups', 'Mọi nhóm')}</option>
                      {Array.from(new Set(signers.map((w) => w.group).filter(Boolean))).map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </select>
                  </div>
                  <div className="row spread selectPage">
                    <button
                      className="quiet"
                      disabled={!displayed.length || (!allOnPage && selected.length === 20)}
                      onClick={pickAll}
                    >
                      {allOnPage ? tr('Deselect page', 'Bỏ chọn trang này') : tr('Select page', 'Chọn trang')}
                    </button>
                    <button className="quiet" disabled={!selected.length} onClick={() => select([])}>
                      {tr('Clear all', 'Xóa chọn')} ({selected.length}/20)
                    </button>
                  </div>
                  {!!funds.count && (
                    <div className="row spread balanceTools">
                      <button
                        className="mint"
                        title={tr(
                          'Replace selection with funded wallets on this page',
                          'Chỉ chọn các ví có số dư trên trang này',
                        )}
                        disabled={funds.loading || !funded.length}
                        onClick={() => select(funded.map((w) => w.address))}
                      >
                        {tr('Select funded', 'Chọn ví có số dư')} ({funded.length})
                      </button>
                      <LiveControl funds={funds} />
                      <button className="quiet" onClick={funds.stop}>
                        {tr('Hide', 'Ẩn số dư')}
                      </button>
                    </div>
                  )}
                  {funds.error && !funds.loading && (
                    <button className="gold retryBalances" title={funds.error} onClick={funds.retry}>
                      {tr('Incomplete balances · Retry', 'Thiếu số dư · Thử lại')}
                    </button>
                  )}
                  <div className="tradeList">
                    {displayed.map((w) => (
                      <div
                        key={w.address}
                        className={'tradeRow ' + (selected.includes(w.address) ? 'picked' : '')}
                      >
                        <label className="row">
                          <input
                            type="checkbox"
                            disabled={selected.length >= 20 && !selected.includes(w.address)}
                            checked={selected.includes(w.address)}
                            onChange={() => toggle(w.address)}
                          />
                          <div className="labelWrap">
                            <strong>{w.name}</strong>
                            <small className="mono" title={w.address}>
                              {short(w.address, 5)}
                            </small>
                          </div>
                        </label>
                        <div className="row holdings">
                          <span className="nativeNumber" title={numbers.get(w.address)}>
                            {!numbers.has(w.address) && funds.pending(w.address)
                              ? '…'
                              : brief(numbers.get(w.address))}
                            <small> {native}</small>
                          </span>
                          <span className="assetNumber" title={current ? tokens.get(w.address) : undefined}>
                            {current && token && !tokens.has(w.address) && funds.pending(w.address)
                              ? '…'
                              : current
                                ? brief(tokens.get(w.address))
                                : '—'}
                            <small> {symbol}</small>
                          </span>
                        </div>
                        <div className="row">
                          <button
                            disabled={busy}
                            onClick={() => {
                              select([w.address])
                              if (!amount || split || !draft) {
                                setSide('buy')
                                expand(false)
                                ;(draft ? amountField : input).current?.focus()
                                return
                              }
                              void run(() => prepare('buy', [w.address]))
                            }}
                            className="miniBuy"
                          >
                            {tr('Buy', 'Mua')}
                          </button>
                          <button
                            disabled={busy}
                            onClick={() => {
                              select([w.address])
                              if (!draft || (!usePct && !qty)) {
                                setSide('sell')
                                expand(false)
                                ;(draft ? amountField : input).current?.focus()
                                return
                              }
                              void run(() => prepare('sell', [w.address]))
                            }}
                            className="miniSell"
                          >
                            {tr('Sell', 'Bán')}
                          </button>
                        </div>
                      </div>
                    ))}
                    {visible.length === 0 && (
                      <p className="pad">{tr('No wallets found.', 'Không tìm thấy ví.')}</p>
                    )}
                  </div>
                  <div className="row spread pad walletPagination">
                    <button className="link" onClick={refreshList} disabled={busy || funds.loading}>
                      {funds.loading
                        ? tr('Loading…', 'Đang tải…')
                        : funds.count
                          ? tr('Refresh balances', 'Cập nhật số dư')
                          : tr('Fetch balances', 'Tải số dư')}
                    </button>
                    {visible.length > 20 && (
                      <div className="row">
                        <button disabled={!page} onClick={() => showPage(page - 1)}>
                          ←
                        </button>
                        {page + 1}/{Math.ceil(visible.length / 20)}
                        <button
                          disabled={(page + 1) * 20 >= visible.length}
                          onClick={() => showPage(page + 1)}
                        >
                          →
                        </button>
                      </div>
                    )}
                  </div>
                  {!account?.backedUp && (
                    <button className="backupLink gold" onClick={() => open('backup')}>
                      <ShieldCheck size={15} />
                      {tr('Back up wallets', 'Sao lưu ví')} ↗
                    </button>
                  )}
                </>
              )}
              <div className="deskLinks">
                <small>{tr('Workspace', 'Công cụ')}</small>
                <button onClick={() => open('wallets')}>
                  <FolderKey />
                  {tr('My wallets', 'Quản lý ví')}
                </button>
                <button onClick={() => open('send')}>
                  <ArrowUpRight />
                  {tr('Multi sender', 'Gửi hàng loạt')}
                </button>
                <button onClick={() => open('collect')}>
                  <Layers />
                  {tr('Multi collect', 'Gom tài sản')}
                </button>
                <button onClick={() => open('balances')}>
                  <Landmark />
                  {tr('Balance checker', 'Tra cứu số dư')}
                </button>
                <button onClick={() => open('activity')}>
                  <History />
                  {tr('Activity', 'Hoạt động')}
                </button>
              </div>
            </section>
          )}
          <aside className="deskRight">
            <Market pair={pair} loading={loading} refresh={refreshPrice} token={current ? token : ''} />
            <section className="recent">
              {board && (
                <button className="link backToGrid" onClick={() => window.scrollTo({ top: 0 })}>
                  ↑ {tr('Wallets & order', 'Ví và lệnh')}
                </button>
              )}
              <div className="row spread">
                <h3>
                  <History size={16} /> {tr('Recent trades', 'Lệnh gần đây')}
                </h3>
                {account && (
                  <button className="quiet" onClick={() => open('activity')}>
                    {tr('View all', 'Xem tất cả')} ↗
                  </button>
                )}
              </div>
              {!latest.length ? (
                <p>{tr('No trades on this network yet.', 'Chưa có lệnh trên mạng này.')}</p>
              ) : (
                latest.map((e) => (
                  <a
                    key={e.hash}
                    className="row spread"
                    target="_blank"
                    rel="noreferrer"
                    href={explorer(chain, e.hash, true)}
                  >
                    <div>
                      <b className={e.action === 'Sell' ? 'red' : 'lime'}>{e.action}</b> {e.amount}
                      {e.token && <p className="mono">{short(e.token, 5)}</p>}
                    </div>
                    <small>{e.status} ↗</small>
                  </a>
                ))
              )}
            </section>
          </aside>
          <section className={'ticket stack' + (buy ? '' : ' selling')} inert={busy}>
            <div className="switches">
              <button className="buy" disabled={busy} aria-pressed={buy} onClick={() => setSide('buy')}>
                <ArrowDownRight size={18} />
                {tr('Buy', 'Mua')}
              </button>
              <button className="sell" disabled={busy} aria-pressed={!buy} onClick={() => setSide('sell')}>
                <ArrowUpRight size={18} />
                {tr('Sell', 'Bán')}
              </button>
            </div>
            <div className="quantityBlock">
              <div className="row spread">
                <label htmlFor="orderAmount">
                  {buy ? tr('Buy amount', 'Số tiền mua') : tr('Sell per wallet', 'Bán mỗi ví')}
                </label>
                <div className="quantityMode">
                  {buy ? (
                    <>
                      <button aria-pressed={!split} onClick={() => setSplit(false)}>
                        {tr('Per wallet', 'Mỗi ví')}
                      </button>
                      <button aria-pressed={split} onClick={() => setSplit(true)}>
                        {tr('Split total', 'Chia đều tổng')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button aria-pressed={usePct} onClick={() => setPct(true)}>
                        {tr('% balance', '% số dư')}
                      </button>
                      <button aria-pressed={!usePct} onClick={() => setPct(false)}>
                        {tr('Token amount', 'Số token')}
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="amountInput">
                <input
                  id="orderAmount"
                  ref={amountField}
                  aria-label={
                    buy && split
                      ? tr('Total budget', 'Tổng ngân sách')
                      : !buy && usePct
                        ? tr('Percentage to sell', 'Tỷ lệ bán')
                        : tr('Amount per wallet', 'Số tiền mỗi ví')
                  }
                  inputMode="decimal"
                  maxLength={90}
                  placeholder="0.00"
                  value={value}
                  onChange={(e) => editAmount(e.target.value.trim().replace(/^\./, '0.'))}
                />
                {buy ? (
                  <b>
                    <ChainIcon chain={chain} />
                    {native}
                  </b>
                ) : (
                  <b>{usePct ? '%' : symbol}</b>
                )}
              </div>
            </div>
            {(buy || usePct) && (
              <div className="preset">
                {(buy ? presets : ['10', '25', '50', '75', '100']).map((v) => (
                  <button
                    key={v}
                    aria-pressed={value === v && (buy || usePct)}
                    onClick={() => {
                      if (buy) editAmount(v)
                      else {
                        setPct(true)
                        editPct(v)
                      }
                    }}
                  >
                    {v}
                    {!buy ? '%' : ''}
                  </button>
                ))}
              </div>
            )}
            <div className="row spread">
              <span>
                {tr('Slippage', 'Trượt giá')}{' '}
                <CircleHelp size={14}>
                  <title>
                    {tr('Maximum difference from the quoted output.', 'Mức trượt giá tối đa so với báo giá.')}
                  </title>
                </CircleHelp>
              </span>
              <div className="slipControls">
                {['0.5', '1', '2'].map((v) => (
                  <button key={v} aria-pressed={slip === v} onClick={() => slippage(v)}>
                    {v}%
                  </button>
                ))}
                <div className="slip">
                  <input
                    aria-label="Slippage"
                    value={slip}
                    onChange={(e) => slippage(e.target.value.trim().replace(/^\./, '0.'))}
                    inputMode="decimal"
                  />
                  %
                </div>
              </div>
            </div>
            <div className="orderDetails stack">
              <div className="row spread">
                <small>{tr('Route', 'Qua')}</small>
                <b>{markets[chain.id]}</b>
              </div>
              <div className="row spread">
                <small>{tr('Selected wallets', 'Ví đã chọn')}</small>
                <button
                  className="checkSelection"
                  aria-expanded={showSelection}
                  disabled={!selected.length}
                  onClick={() => setShowSelection(!showSelection)}
                >
                  <Users size={14} />
                  {selected.length}
                  {!!hiddenCount && (
                    <span className="gold">
                      ({hiddenCount} {tr('hidden', 'đang ẩn')})
                    </span>
                  )}
                  <ChevronRight size={14} />
                </button>
              </div>
              {showSelection && !!selected.length && (
                <div className="selectedAmounts">
                  {selected.map((a, i) => (
                    <div className={'row spread' + (shortfalls.includes(a) ? ' lowFunds' : '')} key={a}>
                      <span>
                        {signers.find((w) => w.address === a)?.name} · {short(a, 4)}
                        {shortfalls.includes(a) && ` · ${tr('Low balance', 'Thiếu số dư')}`}
                      </span>
                      <b className="break">
                        {allocation[i]
                          ? `${allocation[i]} ${buy ? native : symbol}`
                          : !buy && usePct
                            ? `${percent}%`
                            : '—'}
                      </b>
                      {board && (
                        <button
                          type="button"
                          title={tr('Deselect wallet', 'Bỏ chọn ví')}
                          onClick={() => select(selected.filter((x) => x !== a))}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {buy && split && !!allocation.length && (
                <div className="row spread">
                  <small>{tr('Each wallet', 'Mỗi ví')}</small>
                  <b className="break">
                    {allocation[0] === allocation.at(-1)
                      ? allocation[0]
                      : `${allocation.at(-1)} – ${allocation[0]}`}{' '}
                    {native}
                  </b>
                </div>
              )}
              <div className="row spread">
                <small>{tr('Total input', 'Tổng đầu vào')}</small>
                <b className="break orderTotal" aria-live="polite">
                  {orderTotal}
                </b>
              </div>
            </div>
            {shortfalls.length > 0 && (
              <div className="boardWarning">
                {shortfalls.length}{' '}
                {tr(
                  'wallet(s) may lack funds. Refresh balances or adjust the order.',
                  'ví có thể thiếu số dư. Cập nhật số dư hoặc chỉnh lại lệnh.',
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowSelection(true)
                  }}
                >
                  {tr('See details', 'Xem chi tiết')}
                </button>
              </div>
            )}
            {issue && value && !!selected.length && (
              <small className="red" role="status">
                {issue}
              </small>
            )}
            <div className="orderAction">
              <button
                className={buy ? 'primary' : 'primary sellAction'}
                disabled={busy || !!(selected.length && value && draft && issue)}
                onClick={() => {
                  if (!account) open('vault')
                  else if (!signers.length) open('generate')
                  else if (!selected.length) {
                    if (board) focusBoard(true)
                    else {
                      expand(true)
                      document.querySelector('#tradeWallets')?.scrollIntoView({ block: 'center' })
                    }
                  } else if (!draft) input.current?.focus()
                  else if (isSymbol(draft)) input.current?.form?.requestSubmit()
                  else if (!value) amountField.current?.focus()
                  else void run(() => prepare(side, selected))
                }}
              >
                {busy ? <LoaderCircle className="spin" size={17} /> : <ArrowRightLeft size={17} />}
                {busy ? tr('Working…', 'Đang xử lý…') : reviewLabel}
                {!busy && orderTotal !== '—' && !!selected.length && draft && (
                  <span className="mobileTotal">{orderTotal}</span>
                )}
              </button>
            </div>
            <small>
              {tr(
                'Review minimum output and fees before signing.',
                'Xem số tối thiểu nhận được và phí trước khi ký.',
              )}{' '}
              {sol
                ? tr('Direct SOL pools, classic SPL tokens.', 'Pool SOL trực tiếp, token SPL chuẩn.')
                : tr('Direct V2 pools only.', 'Chỉ các pool V2 trực tiếp.')}
            </small>
            {chain.id === 'bsc' && (
              <small className="gold">
                {tr(
                  'GMGN disabled: its router changed and requires verification.',
                  'Tạm khóa GMGN: hợp đồng định tuyến đã thay đổi và cần xác minh lại.',
                )}
              </small>
            )}
          </section>
          <div className="deskBar">
            <span>
              <LockKeyholeOpen size={14} />{' '}
              {account ? tr('Vault unlocked', 'Đã mở kho ví') : tr('Local vault', 'Kho ví cục bộ')}
            </span>
            <button onClick={() => open('about')}>{tr('Security', 'Bảo mật')}</button>
            <button onClick={() => open('settings')}>
              <Settings2 size={14} /> {tr('Settings', 'Cài đặt')}
            </button>
          </div>
        </>
      )}
      {review && (
        <Dialog
          wide
          title={
            approving ? tr('Review approvals', 'Kiểm tra cấp quyền') : tr('Review trade', 'Kiểm tra lệnh')
          }
          onDismiss={back}
        >
          {approving && (
            <div className="warning approvalNote">
              {tr(
                'Approval only. Wait for confirmation, then select Sell again to get a fresh quote.',
                'Chỉ cấp quyền. Chờ xác nhận rồi chọn Bán lần nữa để lấy báo giá mới.',
              )}
            </div>
          )}
          <Confirm key={review.id} review={review} back={back} refresh={() => prepare(side, selected)} />
        </Dialog>
      )}
    </main>
  )
}
