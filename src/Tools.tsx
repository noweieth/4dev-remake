import { useState } from 'react'
import { ArrowDownUp, ArrowUpRight, Search, Wallet } from 'lucide-react'
import { CopyButton, Dialog, Field, Form, NetworkLine, Submit, text, useHub } from './ui'
import { decimal, explorer, short, units } from './model'
import { balances } from './rpc'
import { toolName } from './Home'
import { searchTokens, type Pair } from './tokenSearch'

function Convert() {
  const { tr, chain } = useHub()
  const [places, set] = useState(chain.decimals),
    [reverse, flip] = useState(false),
    [value, change] = useState('1')
  let result = ''
  try {
    if (/^0+$/.test(value) || (!reverse && /^0+\.0+$/.test(value) && value.split('.')[1].length <= places))
      result = '0'
    else result = reverse ? decimal(units(value, 0), places) : units(value, places).toString()
  } catch {
    /* invalid amounts are shown inline */
  }
  const label = places === 18 ? 'Wei' : places === 9 ? 'Lamports / Gwei' : tr('Base units', 'Đơn vị gốc')
  return (
    <Dialog title={toolName('convert', tr)}>
      <div className="stack">
        <Field title={tr('Token decimals', 'Số thập phân')}>
          <select value={places} onChange={(e) => set(Number(e.target.value))}>
            {[
              18,
              9,
              6,
              8,
              ...Array.from({ length: 36 }, (_, i) => i + 1).filter((n) => ![18, 9, 6, 8].includes(n)),
            ].map((n) => (
              <option key={n} value={n}>
                {n}
                {n === 18 ? ' · ETH / BNB' : n === 9 ? ' · SOL / Gwei' : n === 6 ? ' · USDC' : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field title={reverse ? label : 'Token'}>
          <input
            value={value}
            onChange={(e) => change(e.target.value.trim())}
            inputMode="decimal"
            maxLength={110}
          />
        </Field>
        <button
          className="link"
          onClick={() => {
            flip(!reverse)
            change(result || '1')
          }}
        >
          <ArrowDownUp size={16} />
          {tr('Reverse', 'Đảo chiều')}
        </button>
        <div className="result row">
          <div className="flex break">
            <small>{reverse ? 'Token' : label}</small>
            <div className="mono">
              {result || tr('Check amount or decimals', 'Kiểm tra số lượng hoặc độ chính xác')}
            </div>
          </div>
          {result && <CopyButton text={result} />}
        </div>
      </div>
    </Dialog>
  )
}

function BalanceChecker() {
  const { tr, chain, endpoint, wallets } = useHub()
  const [addresses, change] = useState(''),
    [result, set] = useState<Awaited<ReturnType<typeof balances>>>()
  return (
    <Dialog title={toolName('balances', tr)} wide>
      <Form
        submit={async (f) => {
          set(undefined)
          const list = Array.from(new Set(addresses.split(/[\s,]+/).filter(Boolean)))
          if (!list.length || list.length > 500)
            throw Error(tr('Enter 1–500 addresses.', 'Nhập từ 1 đến 500 địa chỉ.'))
          set(await balances(chain, endpoint, list, text(f, 'token').trim()))
        }}
      >
        <NetworkLine />
        <Field
          title={tr('Public addresses', 'Địa chỉ công khai')}
          hint={tr(
            'One per line, up to 500. Only public addresses go to your RPC.',
            'Mỗi dòng một địa chỉ, tối đa 500. Chỉ gửi địa chỉ công khai tới RPC.',
          )}
        >
          <textarea
            required
            value={addresses}
            placeholder={tr('Paste public addresses only', 'Chỉ dán địa chỉ công khai')}
            onChange={(e) => {
              change(e.target.value)
              set(undefined)
            }}
            spellCheck={false}
          />
        </Field>
        {!!wallets.length && (
          <button
            type="button"
            className="link left"
            onClick={() => {
              change(
                wallets
                  .slice(0, 500)
                  .map((w) => w.address)
                  .join('\n'),
              )
              set(undefined)
            }}
          >
            <Wallet size={16} />
            {tr('Use my wallets', 'Dùng các ví của tôi')}
          </button>
        )}
        <Field
          title={tr('Token address (optional)', 'Địa chỉ token (không bắt buộc)')}
          hint={
            chain.family === 'sol'
              ? tr(
                  'Classic SPL associated token accounts only.',
                  'Chỉ hỗ trợ tài khoản liên kết SPL tiêu chuẩn.',
                )
              : undefined
          }
        >
          <input
            name="token"
            onChange={() => set(undefined)}
            placeholder={`${tr('Leave blank for', 'Để trống để xem')} ${chain.unit}`}
            spellCheck={false}
          />
        </Field>
        <Submit>{tr('Check balances', 'Kiểm tra số dư')}</Submit>
        {result && (
          <div className="result stack">
            <strong className="lime break">
              {tr('Total', 'Tổng')} · {result.total} {result.symbol}
            </strong>
            <div className="scrollList">
              {result.values.map((row) => (
                <div key={row.address} className="row spread">
                  <a className="mono" target="_blank" rel="noreferrer" href={explorer(chain, row.address)}>
                    {short(row.address)}
                  </a>
                  <span className="break">{row.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Form>
    </Dialog>
  )
}
function Explorer() {
  const { tr, chain, open } = useHub()
  const [pairs, set] = useState<Pair[]>()
  return (
    <Dialog title={toolName('tokens', tr)} wide>
      <Form
        submit={async (f) => {
          const query = text(f, 'q').trim()
          if (!/^[\w.$-]{1,44}$/.test(query))
            throw Error(
              tr('Use a symbol or a public contract address.', 'Dùng ký hiệu token hoặc địa chỉ hợp đồng.'),
            )
          set(undefined)
          set(await searchTokens(query, chain.id))
        }}
      >
        <NetworkLine />
        <div className="row">
          <input
            className="flex"
            name="q"
            type="search"
            required
            placeholder={tr('Symbol or token address', 'Ký hiệu hoặc địa chỉ token')}
            spellCheck={false}
          />
          <Submit>
            <Search size={17} />
            {tr('Search', 'Tìm')}
          </Submit>
        </div>
        <small>
          {tr(
            'Market data from DexScreener. Check the contract address before trading.',
            'Dữ liệu từ DexScreener. Kiểm tra địa chỉ hợp đồng trước khi giao dịch.',
          )}
        </small>
        {pairs && !pairs.length && (
          <p>
            {tr(
              'No pairs on this network. Try a contract address.',
              'Không tìm thấy cặp giao dịch. Hãy thử địa chỉ hợp đồng.',
            )}
          </p>
        )}
        {pairs && (
          <div className="stack scrollList">
            {pairs.map((p) => (
              <div className="result" key={p.pairAddress}>
                <div className="row spread">
                  <b>
                    {p.baseToken.symbol.slice(0, 20)} / {p.quoteToken.symbol.slice(0, 14)}
                  </b>
                  <span>${p.priceUsd || '—'}</span>
                </div>
                <small>
                  {p.dexId} · {tr('Liquidity', 'Thanh khoản')} ${p.liquidity?.usd?.toLocaleString() || '—'} ·
                  24h: {p.priceChange?.h24 ?? '—'}%
                </small>
                <div className="row">
                  <code className="break flex">{p.baseToken.address}</code>
                  <CopyButton text={p.baseToken.address} />
                </div>
                <div className="row spread">
                  <a
                    href={`https://dexscreener.com/${chain.id}/${encodeURIComponent(p.pairAddress)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {tr('Chart', 'Biểu đồ')} <ArrowUpRight size={14} />
                  </a>
                  <button
                    type="button"
                    className="link"
                    onClick={() => open('swap', undefined, p.baseToken.address)}
                  >
                    {tr('Buy / Sell', 'Mua / Bán')} ↗
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Form>
    </Dialog>
  )
}
export default function Tools({ panel }: { panel: string }) {
  return panel === 'convert' ? <Convert /> : panel === 'tokens' ? <Explorer /> : <BalanceChecker />
}
