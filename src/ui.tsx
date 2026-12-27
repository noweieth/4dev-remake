import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Check, ChevronDown, Copy, LoaderCircle, X } from 'lucide-react'
import type { Account, Chain, Wallet } from './model'
import { errorText, short } from './model'
import type { Tool } from './Art'

export type Panel = Tool | 'settings' | 'networks' | 'vault' | 'edit' | 'security' | 'restore' | 'about'
type Hub = {
  tr: (en: string, vi: string) => string
  account: Account | null
  setAccount: (a: Account) => void
  exists: boolean
  open: (tool: Panel, wallet?: Wallet, token?: string, side?: 'buy' | 'sell') => void
  tradeWallets: (addresses: string[], side: 'buy' | 'sell', token?: string) => void
  close: () => void
  chain: Chain
  changeChain: (c: Chain) => void
  endpoint: string
  setEndpoint: (rpc: string) => void
  notify: (s: string) => void
  lock: () => void
  timeout: number
  setTimeoutMin: (n: number) => void
  wallets: Wallet[]
  selected?: Wallet
  token: string
  busy: boolean
  run: (fn: () => Promise<unknown>) => Promise<void>
  notice: string
  bad: boolean
  clearNotice: () => void
}
export const Context = createContext<Hub>(null!)
export const useHub = () => useContext(Context)
export function Dialog({
  title,
  children,
  wide,
  locked,
  onDismiss,
}: {
  title: string
  children: ReactNode
  wide?: boolean
  locked?: boolean
  onDismiss?: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { close: dismiss, busy, tr, notice, bad, clearNotice } = useHub()
  const close = onDismiss || dismiss
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = ''
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        if (!locked && !busy) close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !locked && !busy) close()
      }}
    >
      <div className="dialogBody">
        <div className="dialogHead">
          <h2>{title}</h2>
          <button
            aria-label={tr('Close', 'Đóng')}
            className="quiet icon"
            disabled={busy || locked}
            onClick={close}
          >
            <X size={20} />
          </button>
        </div>
        {children}
        {notice && (
          <button
            type="button"
            role="alert"
            className={'inlineNotice ' + (bad ? 'bad' : '')}
            onClick={clearNotice}
          >
            {notice}
            <X size={15} />
          </button>
        )}
      </div>
    </dialog>
  )
}
export function Field({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span>{title}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}
export function Form({
  submit,
  children,
}: {
  submit: (data: FormData) => Promise<unknown>
  children: ReactNode
}) {
  const { run, busy } = useHub()
  function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(() => submit(form))
  }
  return (
    <form onSubmit={handle} autoComplete="off">
      <fieldset disabled={busy} className="stack">
        {children}
      </fieldset>
    </form>
  )
}
export function Submit({ children, danger }: { children: ReactNode; danger?: boolean }) {
  const { busy } = useHub()
  return (
    <button className={danger ? 'danger' : 'primary'} type="submit">
      {busy && <LoaderCircle size={16} className="spin" />}
      {children}
    </button>
  )
}
export function CopyButton({ text }: { text: string }) {
  const [copied, set] = useState(false)
  const { notify, tr } = useHub()
  return (
    <button
      className="icon quiet"
      type="button"
      aria-label={tr('Copy address', 'Chép địa chỉ')}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          set(true)
          setTimeout(() => set(false), 1500)
        } catch (e) {
          notify(errorText(e))
        }
      }}
    >
      {copied ? <Check className="lime" size={16} /> : <Copy size={15} />}
    </button>
  )
}
export function ChainIcon({ chain }: { chain: Chain }) {
  return (
    <img width="22" height="22" src={'/chains/' + chain.icon} alt="" className={'chainIcon ' + chain.id} />
  )
}
export function NetworkLine() {
  const { chain, open, tr } = useHub()
  return (
    <button className="networkLine" type="button" onClick={() => open('networks')}>
      <span>{tr('Network', 'Mạng')}</span>
      <b>
        <ChainIcon chain={chain} />
        {chain.name}
        <ChevronDown size={16} />
      </b>
    </button>
  )
}
export function WalletSelect({
  value,
  set,
  allowWatch = false,
}: {
  value: string
  set: (value: string) => void
  allowWatch?: boolean
}) {
  const { wallets } = useHub()
  return (
    <select required value={value} onChange={(e) => set(e.target.value)}>
      {wallets
        .filter((w) => allowWatch || !w.watch)
        .map((w) => (
          <option key={w.address} value={w.address}>
            {w.name} · {short(w.address)}
          </option>
        ))}
    </select>
  )
}
export function text(data: FormData, name: string) {
  return String(data.get(name) || '')
}
export function download(filename: string, content: string, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([content], { type })),
    a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export function pref<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('4dev.ui.' + name) || 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function usePref<T>(name: string, initial: T): [T, (v: T) => void] {
  const [value, set] = useState<T>(() => pref(name, initial))
  return [
    value,
    (v: T) => {
      set(v)
      try {
        localStorage.setItem('4dev.ui.' + name, JSON.stringify(v))
      } catch {
        /* preferences are optional */
      }
    },
  ]
}
