import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity,
  ChartCandlestick,
  Check,
  ChevronDown,
  Globe2,
  LayoutGrid,
  LockKeyhole,
  LockKeyholeOpen,
  Settings2,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react'
import { chains, localError, type Account, type Chain, type Wallet as Record } from './model'
import { ChainIcon, Context, Dialog, Field, Form, Submit, text, useHub, usePref, type Panel } from './ui'
import { closeVault, request } from './client'
import { checkNetwork } from './rpc'
import { rpcUrl } from './model'
import Home from './Home'
import { BalanceSession } from './Balances'
import './style.css'

const WalletPanel = lazy(() => import('./WalletPanel'))
const Tools = lazy(() => import('./Tools'))
const Transactions = lazy(() => import('./Transactions'))
const Trade = lazy(() => import('./Trade'))
const views = ['home', 'swap', 'wallets', 'activity'] as const
const currentView = () =>
  location.hash === '#/trade' ? 'swap' : views.find((v) => location.hash === '#/' + v) || 'home'
const publicTools: Panel[] = ['settings', 'networks', 'about', 'tokens', 'balances', 'convert', 'restore']

function Auth({ done, restore }: { done: (a: Account) => void; restore: boolean }) {
  const { tr, exists, open } = useHub()
  const create = !restore && !exists
  const title = restore
    ? tr('Restore vault', 'Khôi phục kho ví')
    : exists
      ? tr('Unlock vault', 'Mở khóa kho ví')
      : tr('Create vault', 'Tạo kho ví')
  return (
    <Dialog title={title}>
      <Form
        submit={async (data) => {
          const password = text(data, 'password')
          if (create && password !== text(data, 'repeat'))
            throw Error(tr('Passwords do not match.', 'Mật khẩu không khớp.'))
          let account: Account
          if (restore) {
            const file = data.get('file') as File
            if (!file || !file.size || file.size > 10000000) throw Error('Choose a .4dev file under 10 MB.')
            account = await request('restore', { data: await file.text(), password })
          } else account = await request(create ? 'create' : 'unlock', password)
          done(account)
        }}
      >
        <div className="info">
          <ShieldCheck size={21} />
          <span>
            {restore
              ? tr(
                  'Use a .4dev backup and the password you used when exporting it.',
                  'Chọn file .4dev và mật khẩu tại thời điểm sao lưu.',
                )
              : create
                ? tr(
                    'Your keys are encrypted in this browser. No cloud account or password recovery.',
                    'Khóa được mã hóa trong trình duyệt này. Không có tài khoản đám mây hoặc dịch vụ lấy lại mật khẩu.',
                  )
                : tr(
                    'Unlock your encrypted wallets on this device.',
                    'Mở kho ví đã mã hóa trên thiết bị này.',
                  )}
          </span>
        </div>
        {restore && (
          <Field title={tr('Encrypted backup', 'Bản sao lưu')}>
            <input type="file" name="file" accept=".4dev" required />
          </Field>
        )}
        <Field title={tr('Vault password', 'Mật khẩu kho ví')}>
          <input
            autoFocus
            name="password"
            type="password"
            required
            autoComplete={create ? 'new-password' : 'current-password'}
            minLength={12}
            maxLength={256}
            placeholder={tr('At least 12 characters', 'Tối thiểu 12 ký tự')}
          />
        </Field>
        {create && (
          <>
            <Field title={tr('Confirm password', 'Nhập lại mật khẩu')}>
              <input
                name="repeat"
                type="password"
                required
                autoComplete="new-password"
                minLength={12}
                maxLength={256}
              />
            </Field>
            <label className="consent">
              <input type="checkbox" required />
              {tr(
                'I will keep an encrypted backup. Clearing site data or losing my password can permanently lock me out.',
                'Tôi sẽ giữ bản sao lưu. Xóa dữ liệu trang hoặc quên mật khẩu có thể khiến tôi mất quyền truy cập vĩnh viễn.',
              )}
            </label>
          </>
        )}
        <Submit>
          <LockKeyhole size={16} />
          {title}
        </Submit>
        {!exists && (
          <button type="button" className="link" onClick={() => open(restore ? 'vault' : 'restore')}>
            {restore
              ? tr('Create a new vault', 'Tạo kho ví mới')
              : tr('Restore from backup', 'Khôi phục từ bản sao lưu')}
          </button>
        )}
        {exists && (
          <small>
            {tr(
              'Lost access? Restore a backup in a separate browser profile. This vault will never be overwritten.',
              'Mất quyền truy cập? Khôi phục bản sao trên một hồ sơ trình duyệt khác. Kho hiện tại sẽ được giữ nguyên.',
            )}
          </small>
        )}
      </Form>
    </Dialog>
  )
}

function Preferences({ panel }: { panel: Panel }) {
  const {
    tr,
    chain,
    endpoint,
    changeChain,
    setEndpoint,
    account,
    open,
    close,
    lock,
    timeout,
    setTimeoutMin,
    notify,
  } = useHub()
  if (panel === 'networks')
    return (
      <Dialog title={tr('Select network', 'Chọn mạng')}>
        <div className="stack">
          {[false, true].map((test) => (
            <div key={String(test)}>
              <h4>{test ? 'Testnet' : 'Mainnet'}</h4>
              <div className="networkGrid">
                {chains
                  .filter((x) => !!x.test === test)
                  .map((c) => (
                    <button key={c.id} aria-pressed={chain.id === c.id} onClick={() => changeChain(c)}>
                      <ChainIcon chain={c} />
                      {c.name}
                      {c.id === chain.id && <Check size={16} />}
                    </button>
                  ))}
              </div>
            </div>
          ))}
          <small>
            {tr(
              'EVM addresses are shared across EVM chains. Always check the network before signing.',
              'Ví EVM dùng chung địa chỉ giữa các mạng EVM. Kiểm tra mạng trước khi ký.',
            )}
          </small>
        </div>
      </Dialog>
    )
  if (panel === 'about')
    return (
      <Dialog title={tr('How 4dev works', 'Cách sử dụng 4dev')}>
        <div className="stack prose">
          <h3>01 · {tr('Create your vault', 'Tạo kho ví')}</h3>
          <p>
            {tr(
              'Choose a strong password. Generate wallets or import them. Use a separate browser profile for a second vault.',
              'Đặt mật khẩu mạnh. Tạo hoặc nhập ví. Dùng một hồ sơ trình duyệt khác để tạo thêm kho.',
            )}
          </p>
          <h3>02 · {tr('Back up offline', 'Sao lưu ngoại tuyến')}</h3>
          <p>
            {tr(
              'Download a fresh backup after adding wallets. Keep it and your password in separate safe places. Check recovery on a second device before funding.',
              'Tải bản sao mới khi thêm ví. Giữ file và mật khẩu ở hai nơi riêng biệt. Thử khôi phục trên thiết bị khác trước khi nạp tiền.',
            )}
          </p>
          <h3>03 · {tr('Verify & sign', 'Kiểm tra và ký')}</h3>
          <p>
            {tr(
              'Try transfers on testnet first. Check the chain, contract, minimum output and fees. Every wallet submits a separate transaction. A batch may finish partially.',
              'Thử chuyển tiền trên testnet trước. Kiểm tra mạng, hợp đồng, mức nhận tối thiểu và phí. Mỗi ví gửi giao dịch riêng. Có thể chỉ một phần lệnh thành công.',
            )}
          </p>
          <h3>04 · {tr('Privacy', 'Quyền riêng tư')}</h3>
          <p>
            {tr(
              'RPCs see public addresses and signed transactions. DexScreener, GeckoTerminal and Raydium receive public market queries. Your last token address is saved locally. Never enter keys in a search field. Only use trusted devices, extensions and RPCs.',
              'RPC nhận địa chỉ công khai và giao dịch đã ký. DexScreener, GeckoTerminal và Raydium nhận truy vấn thị trường. Trình duyệt lưu địa chỉ token gần nhất. Không dán khóa vào ô tìm kiếm. Chỉ dùng thiết bị, tiện ích và RPC đáng tin cậy.',
            )}
          </p>
          <button className="primary" onClick={close}>
            {tr('Got it', 'Đã hiểu')}
          </button>
        </div>
      </Dialog>
    )
  return (
    <Dialog title={tr('Settings', 'Cài đặt')}>
      <Form
        submit={async (data) => {
          const value = rpcUrl(text(data, 'url').trim())
          await checkNetwork(chain, value)
          setEndpoint(value)
          setTimeoutMin(Number(data.get('time')))
          close()
          notify(tr('Network verified. Settings saved.', 'Đã kiểm tra mạng và lưu cài đặt.'))
        }}
      >
        <Field
          title={`${chain.name} RPC`}
          hint={tr(
            'HTTPS only. Custom URLs are kept in memory until reload.',
            'Chỉ HTTPS. URL tùy chỉnh được giữ trong bộ nhớ đến khi tải lại trang.',
          )}
        >
          <input name="url" type="url" required defaultValue={endpoint} />
        </Field>
        <button
          className="link left"
          type="button"
          onClick={(e) => {
            ;(e.currentTarget.form!.elements.namedItem('url') as HTMLInputElement).value = chain.rpc
          }}
        >
          {tr('Use default RPC', 'Dùng RPC mặc định')}
        </button>
        <Field title={tr('Auto-lock after inactivity', 'Tự khóa khi không hoạt động')}>
          <select name="time" defaultValue={timeout}>
            {[1, 5, 10, 15, 30].map((n) => (
              <option key={n} value={n}>
                {n} {tr('minutes', 'phút')}
              </option>
            ))}
          </select>
        </Field>
        <Submit>{tr('Verify RPC & save', 'Kiểm tra RPC và lưu')}</Submit>
        {account && (
          <div className="stack">
            <button className="secondary" type="button" onClick={() => open('backup')}>
              {tr('Export encrypted backup', 'Xuất bản sao lưu')}
            </button>
            <button className="secondary" type="button" onClick={() => open('security')}>
              {tr('Change password', 'Đổi mật khẩu')}
            </button>
            <button type="button" className="link" onClick={lock}>
              <LockKeyhole size={16} />
              {tr('Lock vault', 'Khóa kho ví')}
            </button>
          </div>
        )}
      </Form>
    </Dialog>
  )
}

function App() {
  const [lang, setLang] = usePref(
      'language',
      navigator.language.toLowerCase().startsWith('vi') ? 'vi' : 'en',
    ),
    [chainId, setChainId] = usePref('chain', 'solana'),
    [timeout, setTimeoutMin] = usePref('timeout', 5)
  const [account, setAccount] = useState<Account | null>(null),
    [exists, setExists] = useState(false),
    [ready, setReady] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null),
    [destination, setDestination] = useState<Panel>('wallets'),
    [view, setView] = useState(currentView)
  const [selected, pick] = useState<Record>(),
    [token, setToken] = useState(''),
    [rpcs, setRpcs] = useState<Map<string, string>>(new Map())
  const [trade, setTrade] = useState<{
    addresses?: string[]
    token: string
    side: 'buy' | 'sell'
    network: string
    key: number
  }>({ token: '', side: 'buy', network: chainId, key: 0 })
  const [busy, setBusy] = useState(false),
    [toast, setToast] = useState(''),
    [error, setError] = useState('')
  const channel = useRef<BroadcastChannel | null>(null),
    running = useRef(false),
    timer = useRef<number>(0),
    previous = useRef<Panel | null>(null)
  const tr = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  const chain = chains.find((c) => c.id === chainId) || chains[0]
  const wallets = useMemo(
    () => account?.wallets.filter((w) => w.family === chain.family) || [],
    [account, chain.family],
  )
  const notify = (s: string) => {
    setToast(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 3600)
  }
  const run = async (fn: () => Promise<unknown>) => {
    if (running.current) return
    running.current = true
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(localError(e, lang))
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  const go = (v: (typeof views)[number]) => {
    const hash = '#/' + (v === 'swap' ? 'trade' : v)
    setView(v)
    if (location.hash !== hash) window.history.pushState(null, '', hash)
    window.scrollTo({ top: 0 })
  }
  const close = () => {
    setError('')
    setPanel(null)
    pick(undefined)
    setToken('')
    previous.current = null
    setDestination('wallets')
  }
  const tradeWallets = (addresses: string[], side: 'buy' | 'sell', token = '') => {
    if (addresses.length > 20 || addresses.some((a) => !wallets.some((w) => w.address === a && !w.watch)))
      return
    setToast('')
    setTrade({ addresses, token, side, network: chain.id, key: Date.now() })
    go('swap')
    close()
  }
  const open = (target: Panel, wallet?: Record, asset = '', side: 'buy' | 'sell' = 'buy') => {
    setError('')
    setToast('')
    if (target === 'swap') {
      if (wallet || asset || view !== 'swap') tradeWallets(wallet ? [wallet.address] : [], side, asset)
      else {
        go('swap')
        close()
      }
      return
    }
    if (target === 'networks') previous.current = panel
    if (target === 'vault' || target === 'restore') {
      if (view === 'swap') setDestination('swap')
      setPanel(target)
      return
    }
    pick(wallet)
    setToken(asset)
    if (!account && !publicTools.includes(target)) {
      setDestination(target)
      setPanel('vault')
      return
    }
    if (target === 'wallets' || target === 'activity') {
      go(target)
      close()
      return
    }
    setPanel(target)
  }
  const changeChain = (c: Chain) => {
    const back = previous.current
    close()
    setChainId(c.id)
    if (back && !['edit', 'vault', 'restore'].includes(back)) setPanel(back)
  }
  const done = (a: Account) => {
    setAccount(a)
    setExists(true)
    setError('')
    channel.current?.postMessage('exists')
    if (destination === 'swap') {
      close()
    } else if (destination === 'wallets' || destination === 'activity') {
      go(view === 'activity' ? 'activity' : destination)
      close()
    } else setPanel(destination)
    setDestination('wallets')
  }
  const lock = useCallback((broadcast = true) => {
    closeVault()
    setAccount(null)
    setTrade((t) => ({ ...t, addresses: undefined, key: Date.now() }))
    setPanel(null)
    setDestination('wallets')
    setError('')
    pick(undefined)
    setToken('')
    setToast('')
    previous.current = null
    if (broadcast) channel.current?.postMessage('lock')
  }, [])
  useEffect(() => {
    if (window.top !== window.self || !window.isSecureContext) return
    request('exists', undefined)
      .then((v) => {
        setExists(v)
        setReady(true)
      })
      .catch(() => setError('IndexedDB is unavailable. Enable site storage and reload.'))
    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('4dev-lock')
      channel.current.onmessage = (e) => {
        if (e.data === 'lock') lock(false)
        if (e.data === 'exists') setExists(true)
      }
    }
    const hide = () => lock(false),
      pop = () => {
        setView(currentView())
        close()
      },
      lockOthers = () => channel.current?.postMessage('lock')
    addEventListener('pagehide', hide)
    addEventListener('popstate', pop)
    addEventListener('vaultfault', hide)
    addEventListener('vaultaccesschanged', lockOthers)
    return () => {
      channel.current?.close()
      removeEventListener('pagehide', hide)
      removeEventListener('popstate', pop)
      removeEventListener('vaultfault', hide)
      removeEventListener('vaultaccesschanged', lockOthers)
    }
  }, [lock])
  const unlocked = !!account
  useEffect(() => {
    if (!unlocked) return
    const max = Math.max(1, Math.min(30, Number(timeout) || 5)) * 60000
    let last = Date.now()
    const tick = () => {
      if (Date.now() - last >= max) lock()
    }
    const touch = () => {
      tick()
      last = Date.now()
    }
    const interval = setInterval(tick, 2500)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('pointerdown', touch, true)
    window.addEventListener('keydown', touch, true)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('pointerdown', touch, true)
      window.removeEventListener('keydown', touch, true)
    }
  }, [unlocked, timeout, lock])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const dialog = panel || (view !== 'home' && view !== 'swap' && !account ? 'vault' : null)
  let modal: ReactNode = null
  if (dialog === 'vault' || dialog === 'restore')
    modal = ready ? <Auth key={dialog} done={done} restore={dialog === 'restore'} /> : null
  else if (dialog === 'settings' || dialog === 'about' || dialog === 'networks')
    modal = <Preferences panel={dialog} />
  else if (dialog === 'send' || dialog === 'collect')
    modal = <Transactions mode={dialog} key={dialog + chain.id} />
  else if (dialog === 'tokens' || dialog === 'convert' || dialog === 'balances')
    modal = <Tools panel={dialog} key={dialog + chain.id} />
  else if (dialog && account) modal = <WalletPanel panel={dialog} key={dialog + chain.id} />
  if (!window.isSecureContext || window.top !== window.self)
    return <div className="empty">Open 4dev directly on HTTPS or localhost.</div>
  const nav = [
    { icon: LayoutGrid, name: tr('Tools', 'Công cụ') },
    { icon: ChartCandlestick, name: tr('Trade', 'Giao dịch') },
    { icon: Wallet, name: tr('Wallets', 'Ví') },
    { icon: Activity, name: tr('Activity', 'Hoạt động') },
  ]
  return (
    <Context.Provider
      value={{
        tr,
        account,
        setAccount,
        exists,
        open,
        close: () => {
          close()
          if (!account && (view === 'wallets' || view === 'activity')) go('home')
        },
        chain,
        changeChain,
        tradeWallets,
        endpoint: rpcs.get(chain.id) || chain.rpc,
        setEndpoint: (value) => setRpcs(new Map(rpcs).set(chain.id, value)),
        notify,
        lock: () => lock(),
        timeout,
        setTimeoutMin,
        wallets,
        selected,
        token,
        busy,
        run,
        notice: error || toast,
        bad: !!error,
        clearNotice: () => {
          setError('')
          setToast('')
        },
      }}
    >
      <header className="top">
        <div className="shell headerInner">
          <a
            className="logo"
            href="#/home"
            onClick={(e) => {
              e.preventDefault()
              go('home')
              close()
            }}
          >
            <img alt="4dev" src="/logo.png" />
          </a>
          <nav>
            {nav.map(({ icon: Icon, name }, i) => (
              <button
                key={i}
                className={view === views[i] ? 'active' : ''}
                onClick={() => {
                  const v = views[i]
                  if (v === 'home') {
                    go('home')
                    close()
                  } else open(v)
                }}
              >
                <Icon size={17} />
                {name}
              </button>
            ))}
          </nav>
          <div className="rightHead">
            <button className="network" title={chain.name} onClick={() => open('networks')}>
              <ChainIcon chain={chain} />
              <span>{chain.name}</span>
              <ChevronDown size={15} />
            </button>
            <button
              aria-label="English / Tiếng Việt"
              title="English / Tiếng Việt"
              className="language quiet"
              onClick={() => setLang(lang === 'en' ? 'vi' : 'en')}
            >
              <Globe2 size={19} />
              <span>{lang.toUpperCase()}</span>
            </button>
            <button
              className="icon quiet settings"
              aria-label={tr('Settings', 'Cài đặt')}
              onClick={() => open('settings')}
            >
              <Settings2 size={20} />
            </button>
            <button
              disabled={!ready}
              className="primary unlock"
              onClick={() => {
                if (account) {
                  lock()
                  notify(tr('Vault locked', 'Đã khóa kho ví'))
                } else {
                  setDestination('wallets')
                  open('vault')
                }
              }}
            >
              {account ? <LockKeyholeOpen size={17} /> : <Wallet size={18} />}
              <span>
                {account
                  ? tr('Lock vault', 'Khóa ví')
                  : exists
                    ? tr('Unlock vault', 'Mở khóa')
                    : tr('Create vault', 'Tạo kho ví')}
              </span>
            </button>
          </div>
        </div>
      </header>
      {chain.test && (
        <div className="testnet">
          {chain.name} · {tr('Test network — no real funds', 'Mạng thử nghiệm')}
        </div>
      )}
      <div className="shell content">
        <BalanceSession key={chain.id} active={!!account && (view === 'wallets' || view === 'swap')}>
          <Suspense fallback={<div className="empty">…</div>}>
            {view === 'swap' ? (
              <Trade initial={trade.network === chain.id ? trade : undefined} key={trade.key + chain.id} />
            ) : view === 'home' || !account ? (
              <Home />
            ) : (
              <WalletPanel panel={view} key={view + chain.id} />
            )}
          </Suspense>
        </BalanceSession>
      </div>
      <footer className="shell">
        <span>
          <ShieldCheck size={16} />
          {tr('Keys stay in your browser', 'Khóa được lưu trong trình duyệt')}
        </span>
        <button className="quiet" onClick={() => open('about')}>
          {tr('Security & help', 'Bảo mật & hỗ trợ')} ↗
        </button>
      </footer>
      <Suspense fallback={<div className="notice">…</div>}>{modal}</Suspense>
      {!dialog && (error || toast) && (
        <button
          className={'notice ' + (error ? 'bad' : '')}
          role="alert"
          onClick={() => {
            setError('')
            setToast('')
          }}
        >
          {error || toast}
          <X size={16} />
        </button>
      )}
    </Context.Provider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
