import { useEffect, useRef, useState, type RefObject } from 'react'
import { CheckCircle2, LoaderCircle, Search, X } from 'lucide-react'
import { normalize } from './address'
import { short } from './model'
import { searchTokens, type Pair } from './tokenSearch'
import { useHub } from './ui'

export function isSymbol(text: string) {
  return /^[a-z$][a-z\d._-]{0,14}$/i.test(text) && !/^0x/i.test(text)
}

export function TokenField({
  input,
  draft,
  token,
  edit,
  choose,
  refresh,
  symbol,
  loading,
}: {
  input: RefObject<HTMLInputElement | null>
  draft: string
  token: string
  edit: (text: string) => void
  choose: (token: string, symbol?: string) => void
  refresh: () => void
  symbol: string
  loading: boolean
}) {
  const { chain, tr, busy } = useHub()
  const [results, setResults] = useState<Pair[]>(),
    [working, setWorking] = useState(false),
    [message, setMessage] = useState('')
  const request = useRef<AbortController | null>(null)
  const active = !!token && draft === token
  const symbolQuery = isSymbol(draft)
  const invalid = tr(
    `Check the token address on ${chain.name}.`,
    `Kiểm tra lại địa chỉ token trên ${chain.name}.`,
  )
  useEffect(() => {
    setResults(undefined)
    setMessage('')
    setWorking(false)
    let mounted = true
    const timer = window.setTimeout(async () => {
      if (!draft || active || isSymbol(draft)) return
      try {
        const next = await normalize(draft, chain.family)
        if (mounted) choose(next)
      } catch {
        if (mounted) setMessage(invalid)
      }
    }, 250)
    return () => {
      mounted = false
      clearTimeout(timer)
      request.current?.abort()
    }
  }, [draft, active, chain, invalid])
  useEffect(() => {
    const focus = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        input.current?.select()
      }
    }
    window.addEventListener('keydown', focus)
    return () => window.removeEventListener('keydown', focus)
  }, [input])
  async function submit() {
    if (active) {
      refresh()
      return
    }
    if (!draft) {
      input.current?.focus()
      return
    }
    request.current?.abort()
    const ctrl = new AbortController()
    request.current = ctrl
    setMessage('')
    setWorking(true)
    setResults(undefined)
    try {
      if (!isSymbol(draft)) {
        const next = await normalize(draft, chain.family)
        if (!ctrl.signal.aborted) choose(next)
        return
      }
      const pairs = await searchTokens(draft, chain.id, ctrl.signal)
      const seen = new Set<string>()
      const valid = await Promise.all(
        pairs.map(async (p) => {
          try {
            return {
              ...p,
              baseToken: { ...p.baseToken, address: await normalize(p.baseToken.address, chain.family) },
            }
          } catch {
            return undefined
          }
        }),
      )
      if (ctrl.signal.aborted) return
      const matches = valid
        .filter((p): p is Pair => {
          if (!p || seen.has(p.baseToken.address)) return false
          seen.add(p.baseToken.address)
          return true
        })
        .slice(0, 5)
      if (!matches.length)
        setMessage(tr('No matches. Try a contract address.', 'Không có kết quả. Hãy thử địa chỉ hợp đồng.'))
      else setResults(matches)
    } catch {
      if (!ctrl.signal.aborted)
        setMessage(
          symbolQuery
            ? tr(
                'Search unavailable. Paste the address instead.',
                'Tìm kiếm đang lỗi. Bạn có thể dán địa chỉ token.',
              )
            : invalid,
        )
    } finally {
      if (!ctrl.signal.aborted) setWorking(false)
    }
  }
  return (
    <div className="tokenField">
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="searchBar flex">
          {active ? <CheckCircle2 size={17} className="mint" /> : <Search size={17} />}
          <input
            aria-label="Token address"
            ref={input}
            maxLength={128}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={draft}
            disabled={busy}
            placeholder={tr('Token symbol or contract address', 'Mã token hoặc địa chỉ hợp đồng')}
            onChange={(e) => edit(e.target.value.trim())}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                if (results) setResults(undefined)
                else edit('')
              }
            }}
          />
          {draft ? (
            <button
              type="button"
              className="quiet icon"
              aria-label={tr('Clear token', 'Xóa token')}
              onClick={() => {
                edit('')
                input.current?.focus()
              }}
            >
              <X size={15} />
            </button>
          ) : (
            <kbd>{navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl'} K</kbd>
          )}
        </div>
        <button
          className="secondary"
          disabled={busy || working}
          type="submit"
          aria-label={active ? tr('Refresh price', 'Làm mới giá') : tr('Search token', 'Tìm token')}
        >
          {working || (loading && active) ? (
            <LoaderCircle className="spin" size={16} />
          ) : active ? (
            symbol
          ) : symbolQuery || !draft ? (
            tr('Search', 'Tìm')
          ) : (
            tr('Load', 'Tải')
          )}
        </button>
      </form>
      {message && (
        <small role="status" className="red">
          {message}
        </small>
      )}
      {results && (
        <div className="tokenMatches">
          <div className="row spread">
            <small>
              {tr('Check the address before selecting', 'Kiểm tra địa chỉ trước khi chọn')} · {chain.name}
            </small>
            <button aria-label={tr('Close results', 'Đóng kết quả')} onClick={() => setResults(undefined)}>
              <X size={16} />
            </button>
          </div>
          {results.map(({ baseToken: t, liquidity, dexId }) => (
            <button
              key={t.address}
              title={t.address}
              onClick={() => {
                setResults(undefined)
                choose(t.address, t.symbol)
              }}
            >
              <span>
                <b>{t.symbol.slice(0, 18)}</b> <small>{dexId}</small>
                <code>{short(t.address, 9)}</code>
              </span>
              <small>
                {tr('Liquidity', 'Thanh khoản')}
                <br />
                {liquidity?.usd ? `$${liquidity.usd.toLocaleString('en-US')}` : '—'}
              </small>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
