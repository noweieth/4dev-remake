import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Eye,
  EyeOff,
  FileKey2,
  FolderKey,
  KeyRound,
  Pencil,
  Pin,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react'
import { request } from './client'
import { searchKey } from './model'
import { explorer, short, type Add, type Wallet } from './model'
import { network } from './rpc'
import { LiveControl, total, useBalances } from './Balances'
import { BalanceToken } from './BalanceToken'
import {
  ChainIcon,
  CopyButton,
  Dialog,
  Field,
  Form,
  NetworkLine,
  Submit,
  WalletSelect,
  download,
  text,
  useHub,
  type Panel,
} from './ui'
import { toolName } from './Home'
import { GridButton, WalletOverview, useBoardMode } from './WalletBoard'

function AddWallet({ generate }: { generate: boolean }) {
  const { tr, chain, open, account, setAccount, notify, close: closePanel } = useHub()
  const [mode, setMode] = useState<Add['mode']>(generate ? 'create' : 'import')
  const phrase = mode === 'phrase',
    sol = chain.family === 'sol'
  return (
    <Dialog title={toolName(generate ? 'generate' : 'import', tr)}>
      <Form
        submit={async (f) => {
          const next = await request('add', {
            mode,
            family: chain.family,
            input: text(f, 'keys'),
            count: Number(text(f, 'count') || 1),
            start: Number(text(f, 'start') || 0),
            name: text(f, 'name'),
            group: text(f, 'group'),
          })
          setAccount(next)
          if (location.hash === '#/trade') closePanel()
          else open('wallets')
          notify(`${next.wallets.length - account!.wallets.length} ${tr('wallet(s) added', 'ví đã thêm')}`)
        }}
      >
        <NetworkLine />
        {generate ? (
          <div className="info">
            <KeyRound size={20} />
            {tr(
              'Each wallet gets an independent key. Export an encrypted backup before depositing funds.',
              'Mỗi ví có một khóa riêng. Xuất bản sao lưu mã hóa trước khi nạp tiền.',
            )}
          </div>
        ) : (
          <>
            <div className="switches">
              {(['import', 'phrase', 'watch'] as const).map((k, i) => (
                <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}>
                  {
                    [
                      tr('Private keys', 'Khóa riêng'),
                      tr('Seed phrase', 'Cụm từ gốc'),
                      tr('Watch only', 'Theo dõi'),
                    ][i]
                  }
                </button>
              ))}
            </div>
            <Field
              title={
                phrase
                  ? tr('Recovery phrase', 'Cụm từ khôi phục')
                  : mode === 'watch'
                    ? tr('Public addresses', 'Địa chỉ công khai')
                    : tr('Private keys', 'Khóa riêng')
              }
              hint={
                phrase
                  ? tr(
                      'English BIP39 · no extra passphrase. Only the selected derived keys will be stored.',
                      'BIP39 tiếng Anh · không có passphrase bổ sung. Chỉ lưu các khóa đã dẫn xuất.',
                    )
                  : tr(
                      'One per line, maximum 150. Duplicate or invalid entries cancel the entire import.',
                      'Mỗi dòng một mục, tối đa 150. Hủy toàn bộ khi có mục trùng hoặc sai.',
                    )
              }
            >
              <textarea
                key={mode}
                name="keys"
                required
                autoCapitalize="off"
                spellCheck={false}
                autoCorrect="off"
                maxLength={65000}
                className={mode !== 'watch' ? 'sensitive' : ''}
                placeholder={
                  phrase
                    ? '12 / 15 / 18 / 21 / 24 words'
                    : mode === 'watch'
                      ? tr('Wallet addresses', 'Địa chỉ ví')
                      : sol
                        ? 'Base58 / JSON byte array'
                        : '0x…'
                }
              />
            </Field>
          </>
        )}
        {(generate || phrase) && (
          <div className="row">
            <Field title={tr('Number of wallets', 'Số ví')}>
              <input name="count" type="number" min={1} max={150} defaultValue={1} required />
            </Field>
            {phrase && (
              <Field title={tr('Start index', 'Chỉ số đầu')}>
                <input type="number" min={0} max={1000000} name="start" defaultValue={0} required />
              </Field>
            )}
          </div>
        )}
        {phrase && <code>{sol ? "m/44'/501'/i'/0'" : "m/44'/60'/0'/0/i"}</code>}
        <div className="row">
          <Field title={tr('Name prefix', 'Tên ví')}>
            <input name="name" maxLength={40} placeholder="Wallet" />
          </Field>
          <Field title={tr('Group', 'Nhóm')}>
            <input name="group" maxLength={30} placeholder={tr('Optional', 'Tùy chọn')} />
          </Field>
        </div>
        {!sol && (
          <small>
            {tr(
              'This address works on all supported EVM networks.',
              'Địa chỉ này dùng chung cho các mạng EVM được hỗ trợ.',
            )}
          </small>
        )}
        <Submit>
          {generate ? <Plus size={18} /> : <Upload size={17} />}
          {generate ? tr('Generate wallets', 'Tạo ví') : tr('Import wallets', 'Nhập ví')}
        </Submit>
      </Form>
    </Dialog>
  )
}

export function NoWallet({ signing = false }: { signing?: boolean }) {
  const { open, chain, tr } = useHub()
  return (
    <div className="empty">
      <FolderKey size={36} />
      <h3>{tr('Add a wallet', 'Thêm ví')}</h3>
      <p>
        {signing
          ? tr(
              'A signing wallet is required. Watch-only addresses cannot send funds.',
              'Cần ví có khóa để ký. Ví theo dõi không thể gửi tiền.',
            )
          : tr(
              `Create or import your first ${chain.family === 'sol' ? 'Solana' : 'EVM'} wallet. Your keys are encrypted on this device.`,
              `Tạo hoặc nhập ví ${chain.family === 'sol' ? 'Solana' : 'EVM'}. Khóa được mã hóa trên thiết bị này.`,
            )}
      </p>
      <div className="row">
        <button className="primary" onClick={() => open('generate')}>
          <Plus size={17} />
          {tr('Generate', 'Tạo ví')}
        </button>
        <button className="secondary" onClick={() => open('import')}>
          <Upload size={16} />
          {tr('Import', 'Nhập ví')}
        </button>
      </div>
    </div>
  )
}

function Wallets() {
  const { wallets } = useHub()
  const mode = useBoardMode('wallets', wallets.length)
  return mode.board ? <WalletOverview list={mode.list} /> : <WalletList grid={mode.grid} />
}

function WalletList({ grid }: { grid: () => void }) {
  const { tr, open, chain, wallets, account, setAccount, run, busy, clearNotice } = useHub()
  const [query, setQuery] = useState(''),
    [group, chooseGroup] = useState(''),
    [page, setPage] = useState(0),
    [hidden, hide] = useState(false)
  const funds = useBalances()
  const sorted = useMemo(
    () =>
      wallets
        .filter(
          (w) =>
            (!group || w.group === group) &&
            searchKey(`${w.name} ${w.address} ${w.group}`).includes(searchKey(query)),
        )
        .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
    [wallets, group, query],
  )
  const groups = Array.from(new Set(wallets.map((w) => w.group).filter(Boolean)))
  const pageNo = Math.max(0, Math.min(page, Math.ceil(sorted.length / 25) - 1))
  const refresh = () => {
    clearNotice()
    hide(false)
    funds.refresh(sorted)
  }
  const balanceText = (amount?: string, address?: string) =>
    hidden ? '••••' : (amount ?? ((address ? funds.pending(address) : funds.loading) ? '…' : '—'))
  useEffect(() => {
    if (!wallets.some((w) => w.group === group)) chooseGroup('')
  }, [wallets, group])
  return (
    <main className="page workspace stack">
      <div className="row spread intro">
        <div>
          <h1>
            {tr('Wallets', 'Ví')}
            <i>_</i>
          </h1>
          <p>
            {tr('Encrypted on this device', 'Mã hóa trên thiết bị')} ·{' '}
            {chain.family === 'sol' ? 'Solana' : 'EVM'}
          </p>
        </div>
        <div className="row">
          <button className="secondary" onClick={() => open('backup')}>
            <Download size={16} />
            {tr('Backup', 'Sao lưu')}
          </button>
          {!!wallets.length && (
            <>
              <button className="secondary" onClick={() => open('import')}>
                <Upload size={16} />
                {tr('Import', 'Nhập ví')}
              </button>
              <button className="primary" onClick={() => open('generate')}>
                <Plus size={18} />
                {tr('Generate', 'Tạo ví')}
              </button>
            </>
          )}
        </div>
      </div>
      {!account!.backedUp && !!account!.wallets.length && (
        <div className="row spread warning">
          <span>
            {tr(
              'Back up your latest wallet and password changes.',
              'Hãy sao lưu lại sau khi thay đổi ví hoặc mật khẩu.',
            )}
          </span>
          <button onClick={() => open('backup')}>{tr('Back up now', 'Sao lưu ngay')} ↗</button>
        </div>
      )}
      {!wallets.length ? (
        <NoWallet />
      ) : (
        <>
          <section className="surface overview row spread">
            <div className="stack">
              <div className="row">
                <ChainIcon chain={chain} />
                <strong>{chain.name}</strong>
                <button
                  className="icon quiet"
                  aria-label={tr('Refresh balances', 'Tải số dư')}
                  disabled={busy || funds.loading || !sorted.length}
                  onClick={refresh}
                >
                  <RefreshCw className={funds.loading ? 'spin' : ''} size={16} />
                </button>
                <BalanceToken />
                {!!funds.count && <LiveControl funds={funds} />}
              </div>
              <div className="row amount">
                <strong>
                  {balanceText(total(sorted, funds.native))} {chain.unit}
                </strong>
                {funds.token && (
                  <strong className="assetNumber">
                    {balanceText(total(sorted, funds.asset))} {funds.symbol}
                  </strong>
                )}
                <button
                  aria-label="Toggle privacy"
                  className="quiet icon"
                  onClick={() => {
                    hide(!hidden)
                    if (!hidden) funds.stop()
                  }}
                >
                  {hidden ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              <small>
                {sorted.length} {tr('wallets', 'ví')} ·{' '}
                <button className="link" disabled={busy || funds.loading || !sorted.length} onClick={refresh}>
                  {funds.loading ? tr('Loading…', 'Đang tải…') : tr('Fetch balances', 'Tải số dư')}
                </button>{' '}
                {funds.time ? ` · ${new Date(funds.time).toLocaleTimeString()}` : ''}
              </small>
              {funds.error && !funds.loading && (
                <small role="alert" className="gold">
                  {funds.error}{' '}
                  <button className="link" onClick={funds.retry}>
                    {tr('Retry', 'Thử lại')} · {funds.count}
                  </button>
                </small>
              )}
            </div>
            <div className="row">
              {(['send', 'collect', 'swap'] as const).map((k) => (
                <button key={k} className="secondary" onClick={() => open(k)}>
                  {toolName(k, tr)} <ArrowUpRight size={16} />
                </button>
              ))}
            </div>
          </section>
          <div className="row spread walletSearch">
            <div className="searchBar">
              <Search size={18} />
              <input
                placeholder={tr('Search wallets...', 'Tìm ví...')}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(0)
                }}
              />
            </div>
            <GridButton show={grid} />
            <select
              value={group}
              aria-label="Group"
              onChange={(e) => {
                chooseGroup(e.target.value)
                setPage(0)
              }}
            >
              <option value="">{tr('All groups', 'Tất cả nhóm')}</option>
              {groups.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </div>
          <div className="surface records walletLedger">
            <div className="walletRow tableHead">
              <span>{tr('Name', 'Tên ví')}</span>
              <span>{tr('Address', 'Địa chỉ')}</span>
              <span className="nativeNumber">{chain.unit}</span>
              <span className="assetNumber" title={funds.token}>
                {funds.symbol || 'Token'}
              </span>
              <span>{tr('Actions', 'Thao tác')}</span>
            </div>
            {sorted.slice(pageNo * 25, pageNo * 25 + 25).map((w) => (
              <div key={w.address} className="walletRow">
                <div className="row">
                  <button
                    className={'icon quiet ' + (w.pinned ? 'lime' : '')}
                    title={tr('Pin wallet', 'Ghim ví')}
                    disabled={busy}
                    onClick={() =>
                      run(async () => setAccount(await request('update', { ...w, pinned: !w.pinned })))
                    }
                  >
                    <Pin size={15} fill={w.pinned ? 'currentColor' : 'none'} />
                  </button>
                  <div className="labelWrap">
                    <strong>{w.name}</strong>
                    <small>
                      {[w.group, w.watch ? tr('Watch only', 'Theo dõi') : ''].filter(Boolean).join(' · ')}
                    </small>
                  </div>
                </div>
                <div className="row">
                  <a
                    className="mono"
                    href={explorer(chain, w.address)}
                    title={w.address}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {short(w.address)}
                  </a>
                  <CopyButton text={w.address} />
                </div>
                <span className="nativeNumber ledgerValue">
                  <small>{chain.unit}</small>
                  {balanceText(funds.native.values.get(w.address), w.address)}
                </span>
                <span className="assetNumber ledgerValue">
                  <small>{funds.symbol || 'Token'}</small>
                  {funds.token || hidden ? balanceText(funds.asset.values.get(w.address), w.address) : '—'}
                </span>
                <div className="row actions">
                  {!w.watch && (
                    <>
                      <button className="miniBuy" onClick={() => open('swap', w, funds.token)}>
                        {tr('Buy', 'Mua')}
                      </button>
                      <button className="miniSell" onClick={() => open('swap', w, funds.token, 'sell')}>
                        {tr('Sell', 'Bán')}
                      </button>
                      <button
                        title={tr('Send', 'Gửi')}
                        className="icon quiet"
                        onClick={() => open('send', w)}
                      >
                        <ArrowUpRight size={17} />
                      </button>
                    </>
                  )}
                  <button
                    title={tr('Receive', 'Nhận')}
                    className="icon quiet"
                    onClick={() => open('receive', w)}
                  >
                    <QrCode size={17} />
                  </button>
                  <button
                    className="quiet icon"
                    title={tr('Wallet details', 'Chi tiết ví')}
                    onClick={() => open('edit', w)}
                  >
                    <Pencil size={16} />
                  </button>
                </div>
              </div>
            ))}
            {!sorted.length && <p className="pad">{tr('No wallets found.', 'Không tìm thấy ví.')}</p>}
            {sorted.length > 25 && (
              <div className="row spread pad">
                <button className="icon secondary" disabled={!pageNo} onClick={() => setPage(pageNo - 1)}>
                  <ChevronLeft />
                </button>
                {pageNo + 1} / {Math.ceil(sorted.length / 25)}
                <button
                  className="icon secondary"
                  disabled={sorted.length <= (pageNo + 1) * 25}
                  onClick={() => setPage(pageNo + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </main>
  )
}

function WalletEdit({ wallet: w }: { wallet: Wallet }) {
  const { tr, close, setAccount, notify } = useHub()
  const [mode, choose] = useState<'edit' | 'reveal' | 'remove'>('edit')
  const keyField = useRef<HTMLTextAreaElement>(null)
  const [shown, show] = useState(false)
  useEffect(() => {
    if (!shown) return
    const timeout = setTimeout(() => {
      if (keyField.current) keyField.current.value = ''
      show(false)
      choose('edit')
    }, 15000)
    return () => clearTimeout(timeout)
  }, [shown])
  return (
    <Dialog title={tr('Wallet details', 'Chi tiết ví')}>
      <Form
        key={mode}
        submit={async (data) => {
          if (mode === 'reveal') {
            const secret = await request('reveal', { address: w.address, password: text(data, 'password') })
            show(true)
            if (keyField.current) keyField.current.value = secret
            return
          }
          setAccount(
            mode === 'remove'
              ? await request('remove', { address: w.address, password: text(data, 'password') })
              : await request('update', {
                  address: w.address,
                  pinned: w.pinned,
                  name: text(data, 'name'),
                  group: text(data, 'group'),
                }),
          )
          close()
          notify(tr('Wallets updated', 'Đã cập nhật ví'))
        }}
      >
        <div className="row result">
          <code className="break flex">{w.address}</code>
          <CopyButton text={w.address} />
        </div>
        {mode === 'edit' ? (
          <>
            <Field title={tr('Wallet name', 'Tên ví')}>
              <input name="name" required maxLength={48} defaultValue={w.name} />
            </Field>
            <Field title={tr('Group', 'Nhóm')}>
              <input name="group" maxLength={30} defaultValue={w.group} />
            </Field>
            <Submit>{tr('Save changes', 'Lưu thay đổi')}</Submit>
            <div className="row spread">
              {!w.watch && (
                <button className="quiet" type="button" onClick={() => choose('reveal')}>
                  <Eye size={16} />
                  {tr('Reveal key', 'Xem khóa')}
                </button>
              )}
              <button className="red" type="button" onClick={() => choose('remove')}>
                <Trash2 size={15} />
                {tr('Remove', 'Xóa ví')}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="warning">
              {mode === 'remove'
                ? tr(
                    'Permanently removes this wallet from this browser. Make sure you have a working backup.',
                    'Xóa ví vĩnh viễn khỏi trình duyệt này. Đảm bảo bạn có bản sao lưu.',
                  )
                : tr(
                    'Anyone with this key can spend your funds. It will be visible for 15 seconds.',
                    'Ai có khóa đều có thể chuyển tiền. Khóa sẽ hiện trong 15 giây.',
                  )}
            </div>
            <textarea ref={keyField} readOnly hidden={!shown} spellCheck={false} />
            {!shown && (
              <>
                <Field title={tr('Confirm vault password', 'Xác nhận mật khẩu')}>
                  <input type="password" name="password" required />
                </Field>
                <Submit danger>
                  {mode === 'remove'
                    ? tr('Permanently remove', 'Xóa vĩnh viễn')
                    : tr('Show private key', 'Hiển thị khóa riêng')}
                </Submit>
              </>
            )}
          </>
        )}
      </Form>
    </Dialog>
  )
}

function ActivityView() {
  const { account, tr, open, chain, endpoint, setAccount, run, busy, notify } = useHub()
  const entries = account!.history.filter((e) => e.chain === chain.id)
  return (
    <main className="page workspace stack">
      <div className="row spread intro">
        <div>
          <h1>
            {tr('Activity', 'Hoạt động')}
            <i>_</i>
          </h1>
          <p>
            {chain.name} ·{' '}
            {tr(
              'Sent from this vault. Up to 500 recent transactions across all networks.',
              'Đã gửi từ kho này. Tối đa 500 giao dịch gần nhất trên tất cả mạng.',
            )}
          </p>
        </div>
        <button
          className="secondary"
          disabled={busy || !entries.length}
          onClick={() =>
            run(async () => {
              setAccount(await request('refresh', { network: chain.id, rpc: endpoint }))
              notify(tr('Status updated', 'Đã cập nhật'))
            })
          }
        >
          <RefreshCw size={16} className={busy ? 'spin' : ''} />
          {tr('Refresh status', 'Kiểm tra trạng thái')}
        </button>
      </div>
      {entries.length ? (
        <div className="surface records">
          {entries.map((e) => (
            <div key={e.hash} className="row spread pad activityRow">
              <div className="break">
                <strong>
                  {e.action} · {e.amount}
                </strong>
                <p>
                  {short(e.from)} → {short(e.to)}
                </p>
                {e.token && (
                  <a className="mono" target="_blank" rel="noreferrer" href={explorer(chain, e.token)}>
                    Token: {short(e.token)} ↗
                  </a>
                )}
              </div>
              <small>{new Date(e.time).toLocaleString()}</small>
              <span className={e.status === 'confirmed' ? 'lime' : e.status === 'failed' ? 'red' : 'gold'}>
                {e.status}
              </span>
              <a
                target="_blank"
                rel="noreferrer"
                className="link"
                href={explorer(network(e.chain), e.hash, true)}
              >
                {short(e.hash)} ↗
              </a>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">
          <Clock3 size={33} />
          <h3>{tr('No activity yet', 'Chưa có giao dịch')}</h3>
          <p>
            {tr(
              'Your transactions on this network will appear here.',
              'Các giao dịch trên mạng này sẽ hiện tại đây.',
            )}
          </p>
          <button className="primary" onClick={() => open('wallets')}>
            {tr('View wallets', 'Xem ví')}
          </button>
        </div>
      )}
    </main>
  )
}

function Receive() {
  const { tr, wallets, selected, chain } = useHub()
  const [addr, set] = useState(selected?.address || wallets[0]?.address || ''),
    [image, qr] = useState('')
  useEffect(() => {
    let keep = true
    qr('')
    if (addr)
      import('qrcode')
        .then((mod) => mod.toDataURL(addr, { margin: 2, width: 280 }))
        .then((url) => {
          if (keep) qr(url)
        })
    return () => {
      keep = false
    }
  }, [addr])
  return (
    <Dialog title={toolName('receive', tr)}>
      {!wallets.length ? (
        <NoWallet />
      ) : (
        <div className="stack">
          <NetworkLine />
          <WalletSelect value={addr} set={set} allowWatch />
          {image && <img src={image} className="qr" alt="QR" />}
          <div className="result row">
            <code className="break flex">{addr}</code>
            <CopyButton text={addr} />
          </div>
          <div className="info">
            <ArrowDownLeft size={18} />
            {tr(
              'Verify the address and network before depositing.',
              'Kiểm tra địa chỉ và mạng trước khi nạp tiền.',
            )}{' '}
            {chain.name}
          </div>
        </div>
      )}
    </Dialog>
  )
}

export default function WalletPanel({ panel }: { panel: Panel }) {
  const { tr, account, selected, close, setAccount, notify } = useHub()
  if (!account) return null
  if (panel === 'wallets') return <Wallets />
  if (panel === 'generate' || panel === 'import') return <AddWallet generate={panel === 'generate'} />
  if (panel === 'edit' && selected) return <WalletEdit wallet={selected} />
  if (panel === 'activity') return <ActivityView />
  if (panel === 'receive') return <Receive />
  if (panel === 'security')
    return (
      <Dialog title={tr('Change password', 'Đổi mật khẩu')}>
        <Form
          submit={async (data) => {
            const next = text(data, 'next')
            if (next !== text(data, 'repeat'))
              throw Error(tr('Passwords do not match.', 'Mật khẩu không trùng khớp.'))
            setAccount(await request('password', { old: text(data, 'old'), next }))
            close()
            notify(tr('Password changed. Export a new backup.', 'Đã đổi mật khẩu. Hãy sao lưu lại.'))
          }}
        >
          <Field title={tr('Current password', 'Mật khẩu hiện tại')}>
            <input type="password" name="old" required />
          </Field>
          <Field title={tr('New password (12+ characters)', 'Mật khẩu mới (12 ký tự trở lên)')}>
            <input type="password" name="next" minLength={12} required />
          </Field>
          <Field title={tr('Repeat new password', 'Nhập lại mật khẩu mới')}>
            <input type="password" name="repeat" required />
          </Field>
          <p>
            {tr('Previous backups still require the previous password.', 'Bản sao cũ vẫn dùng mật khẩu cũ.')}
          </p>
          <Submit>{tr('Update password', 'Đổi mật khẩu')}</Submit>
        </Form>
      </Dialog>
    )
  return (
    <Dialog title={toolName('backup', tr)}>
      <Form
        submit={async () => {
          const backup = await request('backup', undefined)
          download(`4dev-${new Date().toISOString().slice(0, 10)}.4dev`, backup)
          setAccount({ ...account, backedUp: true })
          close()
          notify(tr('Check your downloads for the .4dev file.', 'Kiểm tra file .4dev vừa tải.'))
        }}
      >
        <div className="info">
          <FileKey2 />
          <span>
            {tr('Encrypted backup', 'Sao lưu mã hóa')} · {account.wallets.length}{' '}
            {tr('wallets across all networks', 'ví trên tất cả mạng')}
          </span>
        </div>
        <p>
          {tr(
            'Includes your private keys, wallet labels and activity. Watch-only entries include only public data. You need your current vault password to restore.',
            'Bao gồm khóa riêng, nhãn ví và lịch sử. Ví theo dõi chỉ gồm dữ liệu công khai. Cần mật khẩu hiện tại để khôi phục.',
          )}
        </p>
        <div className="warning">
          {tr(
            'Keep this file offline. Verify it by restoring in a separate, clean browser profile before deleting any data.',
            'Lưu file ngoại tuyến. Thử khôi phục trên hồ sơ trình duyệt khác trước khi xóa dữ liệu.',
          )}
        </div>
        <Submit>
          <ShieldCheck size={17} />
          {tr('Download .4dev backup', 'Tải file .4dev')}
        </Submit>
      </Form>
    </Dialog>
  )
}
