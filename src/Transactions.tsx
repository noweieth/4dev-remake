import { useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, ShieldCheck, RefreshCw } from 'lucide-react'
import { type Intent, type Review, short, units, decimal } from './model'
import { Dialog, Field, Form, NetworkLine, Submit, WalletSelect, useHub } from './ui'
import { NoWallet } from './WalletPanel'
import { cancelReview, request } from './client'
import { toolName } from './Home'

type Mode = 'send' | 'collect'
export function Confirm({
  review,
  back,
  refresh,
}: {
  review: Review
  back: () => void
  refresh: () => Promise<void>
}) {
  const { tr, chain, busy, setAccount, open, wallets, run } = useHub()
  const [now, set] = useState(Date.now()),
    [sent, finish] = useState<{ count: number; failure?: string }>()
  const seconds = Math.max(0, Math.ceil((review.expires - now) / 1000))
  const names = new Map(wallets.map((w) => [w.address, w.name]))
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 1000)
    return () => {
      clearInterval(t)
      cancelReview(review.id)
    }
  }, [review.id])
  if (sent)
    return (
      <div className="stack">
        <div className={sent.failure ? 'warning' : 'info'}>
          {!sent.failure && <CheckCircle2 />}
          {sent.count} / {review.rows.length}{' '}
          {tr('submitted. Verify confirmations in Activity.', 'đã gửi. Kiểm tra xác nhận ở mục Hoạt động.')}{' '}
          {sent.failure}
        </div>
        <button className="primary" onClick={() => open('activity')}>
          {tr('View activity', 'Xem hoạt động')}
        </button>
      </div>
    )
  return (
    <Form
      submit={async () => {
        if (Date.now() >= review.expires)
          throw Error(tr('Refresh the review before signing.', 'Hãy mô phỏng lại trước khi ký.'))
        const result = await request('broadcast', review.id)
        setAccount(result.account)
        finish(result)
      }}
    >
      <div className="row spread">
        <strong className="lime">
          {chain.name} · {chain.test ? 'Testnet' : 'Mainnet'}
        </strong>
        <small>{review.rpc}</small>
      </div>
      {review.token && (
        <div className="break">
          Token: <code>{review.token}</code>
        </div>
      )}
      {review.totalInput && (
        <div className="reviewTotals">
          <div>
            <small>
              {tr('Total input', 'Tổng đầu vào')} · {review.rows.length} {tr('tx', 'giao dịch')}
            </small>
            <b>{review.totalInput}</b>
          </div>
          {review.minimumOutput && (
            <div>
              <small>{tr('Minimum if all succeed', 'Tối thiểu nếu tất cả thành công')}</small>
              <b className="lime">{review.minimumOutput}</b>
            </div>
          )}
        </div>
      )}
      <div className="stack scrollList">
        {review.rows.map((t, i) => (
          <div key={i} className="result reviewRow">
            <b>
              {i + 1}. {t.action} · {t.amount}
            </b>
            <small>
              {tr('From', 'Từ')} · {names.get(t.from)}
            </small>
            <code>{t.from}</code>
            <small>
              {tr('To / contract', 'Đến / hợp đồng')}
              {names.has(t.to) ? ` · ${names.get(t.to)}` : ''}
            </small>
            <code>{t.to}</code>
            <small>
              {tr('Estimated fee', 'Phí dự kiến')} · {t.fee}
            </small>
            {t.note && <p>{t.note}</p>}
          </div>
        ))}
      </div>
      <div className="row spread">
        <span>{tr('Estimated fees', 'Phí dự kiến')}</span>
        <strong className="break">{review.totalFee}</strong>
      </div>
      <div className="warning">
        {tr(
          'Transactions are irreversible and submitted separately. Network fees can vary. Layer 2 data fees may be extra.',
          'Giao dịch không thể hoàn tác và được gửi riêng lẻ. Phí mạng có thể thay đổi hoặc phát sinh thêm trên Layer 2.',
        )}
      </div>
      {seconds > 0 && (
        <label className="consent">
          <input type="checkbox" required />
          {tr(
            'I verified the network, all addresses, amounts and approvals.',
            'Tôi đã kiểm tra mạng, tất cả địa chỉ, số tiền và quyền chi tiêu.',
          )}
        </label>
      )}
      {seconds > 0 ? (
        <Submit>
          <ShieldCheck size={16} />
          {tr('Sign & send', 'Ký và gửi')} ({seconds}s)
        </Submit>
      ) : (
        <button type="button" className="secondary" disabled={busy} onClick={() => run(refresh)}>
          <RefreshCw className={busy ? 'spin' : ''} size={16} />
          {tr('Review expired · Simulate again', 'Hết hạn · Mô phỏng lại')}
        </button>
      )}
      <button type="button" className="quiet" disabled={busy} onClick={back}>
        {tr('Back to edit', 'Quay lại chỉnh sửa')}
      </button>
    </Form>
  )
}

export default function Transactions({ mode }: { mode: Mode }) {
  const { chain, endpoint, tr, wallets, selected } = useHub()
  const signers = wallets.filter((w) => !w.watch)
  const [from, choose] = useState(selected?.address || signers[0]?.address || '')
  const [sources, select] = useState<string[]>(from ? [from] : [])
  const [amount, setAmount] = useState(''),
    [to, receive] = useState(''),
    [asset, change] = useState('')
  const [review, show] = useState<Review>(),
    [custom, customize] = useState(false)
  const collect = mode === 'collect'
  const title = review ? tr('Review transactions', 'Kiểm tra giao dịch') : toolName(mode, tr)
  const lines = to
    .split(/\r?\n/)
    .map((row) => row.trim())
    .filter(Boolean)
  const addressKey = (address: string) => (chain.family === 'evm' ? address.toLowerCase() : address)
  const destinations = new Set(lines.map((line) => addressKey(line.split(/[\s,;]+/)[0])))
  const canReceive = wallets.filter(
    (w) => collect || (!destinations.has(addressKey(w.address)) && w.address !== from),
  )
  const receivingKey = addressKey(to.trim())
  const setReceiver = (address: string) => {
    if (!address) return
    if (collect) {
      receive(address)
      select(sources.filter((a) => addressKey(a) !== addressKey(address)))
    } else receive([...lines, address].join('\n'))
  }
  const getTransfers = () => {
    const common = amount.trim()
    if (collect && !sources.length) throw Error(tr('Choose a sending wallet.', 'Chọn ví gửi.'))
    if (!collect && lines.length > 20)
      throw Error(tr('Use up to 20 recipients per batch.', 'Tối đa 20 người nhận mỗi lô.'))
    return collect
      ? sources.map((address) => ({ from: address, to: to.trim(), amount: common }))
      : lines.map((line, i) => {
          const [dest, own, ...extra] = line.trim().split(/[\s,;]+/)
          if (extra.length || (!own && !common) || /[,;]$/.test(line))
            throw Error(`${tr('Check amount at row', 'Kiểm tra số tiền dòng')} ${i + 1}`)
          return { from, to: dest, amount: own || common }
        })
  }
  const count = collect ? sources.length : lines.length
  const duplicate = !collect && lines.length !== destinations.size
  const self = collect
    ? sources.some((a) => addressKey(a) === receivingKey)
    : destinations.has(addressKey(from))
  const issue = duplicate
    ? tr('Combine duplicate recipients.', 'Gộp các dòng trùng địa chỉ nhận.')
    : self
      ? tr('The receiving address is also a sender.', 'Ví nhận đang nằm trong danh sách gửi.')
      : count > 20
        ? tr('Up to 20 recipients per batch.', 'Tối đa 20 người nhận mỗi lô.')
        : ''
  let total = '—'
  if (count && !issue) {
    const scale = custom ? 36 : chain.decimals
    try {
      total =
        decimal(
          getTransfers().reduce((sum, row) => sum + units(row.amount, scale), 0n),
          scale,
        ) +
        ' ' +
        (custom ? 'Token' : chain.unit)
    } catch {
      /* partial input */
    }
  }
  const simulate = async () => {
    if (issue) throw Error(issue)
    const transfers = getTransfers()
    if (custom && !asset.trim()) throw Error(tr('Enter a token address.', 'Nhập địa chỉ token.'))
    const intent: Intent = { network: chain.id, rpc: endpoint, token: custom ? asset.trim() : '', transfers }
    show(await request('prepare', intent))
  }
  return (
    <Dialog title={title} wide>
      {review ? (
        <Confirm key={review.id} review={review} back={() => show(undefined)} refresh={simulate} />
      ) : (
        <div className="stack">
          <NetworkLine />
          {!signers.length ? (
            <NoWallet signing />
          ) : (
            <Form submit={simulate}>
              <div className="switches">
                <button type="button" aria-pressed={!custom} onClick={() => customize(false)}>
                  {chain.unit}
                </button>
                <button type="button" aria-pressed={custom} onClick={() => customize(true)}>
                  {chain.family === 'sol' ? 'SPL Token' : 'ERC-20'}
                </button>
              </div>
              {custom && (
                <Field title={tr('Token address', 'Địa chỉ token')}>
                  <input
                    required
                    value={asset}
                    onChange={(e) => change(e.target.value)}
                    placeholder={chain.family === 'sol' ? 'SPL mint' : '0x…'}
                    spellCheck={false}
                  />
                </Field>
              )}
              {collect ? (
                <div className="result">
                  <div className="row spread">
                    <strong>
                      {tr('From', 'Từ')} ({sources.length}/20)
                    </strong>
                    <button
                      type="button"
                      className="link"
                      onClick={() =>
                        select(
                          sources.length
                            ? []
                            : signers
                                .filter((w) => addressKey(w.address) !== receivingKey)
                                .slice(0, 20)
                                .map((w) => w.address),
                        )
                      }
                    >
                      {sources.length ? tr('Clear', 'Bỏ chọn') : tr('Select up to 20', 'Chọn tối đa 20')}
                    </button>
                  </div>
                  <div className="scrollList checks">
                    {signers.map((w) => (
                      <label className="consent" key={w.address}>
                        <input
                          type="checkbox"
                          disabled={
                            (sources.length >= 20 && !sources.includes(w.address)) ||
                            (addressKey(w.address) === receivingKey && !sources.includes(w.address))
                          }
                          checked={sources.includes(w.address)}
                          onChange={(e) =>
                            select(
                              e.target.checked
                                ? [...sources, w.address]
                                : sources.filter((x) => x !== w.address),
                            )
                          }
                        />
                        {w.name} · {short(w.address)}
                      </label>
                    ))}
                  </div>
                </div>
              ) : (
                <Field title={tr('From', 'Từ')}>
                  <WalletSelect value={from} set={choose} />
                </Field>
              )}
              {wallets.length > 1 && (
                <select
                  className="recipientPicker"
                  aria-label={tr('Choose from your wallets', 'Chọn ví nhận có sẵn')}
                  value=""
                  disabled={!canReceive.length || (!collect && count >= 20)}
                  onChange={(e) => setReceiver(e.target.value)}
                >
                  <option value="" disabled>
                    {collect
                      ? tr('Choose a receiving wallet…', 'Chọn ví nhận có sẵn…')
                      : tr('+ Add a recipient from your wallets', '+ Thêm người nhận từ kho ví')}
                  </option>
                  {canReceive.map((w) => (
                    <option value={w.address} key={w.address}>
                      {w.name} · {short(w.address)}
                      {w.watch ? tr(' · Watch only', ' · Theo dõi') : ''}
                    </option>
                  ))}
                </select>
              )}
              <Field
                title={collect ? tr('Receiving address', 'Địa chỉ nhận') : tr('Recipients', 'Địa chỉ nhận')}
                hint={
                  !collect
                    ? tr(
                        'Up to 20 lines. Use address,amount or just an address with a shared amount below.',
                        'Tối đa 20 dòng. Nhập địa chỉ,số tiền hoặc chỉ địa chỉ kèm số tiền chung bên dưới.',
                      )
                    : undefined
                }
              >
                {collect ? (
                  <input required value={to} onChange={(e) => receive(e.target.value)} spellCheck={false} />
                ) : (
                  <textarea
                    required
                    value={to}
                    onChange={(e) => receive(e.target.value)}
                    placeholder={tr('Address,amount', 'Địa chỉ,số tiền')}
                    spellCheck={false}
                  />
                )}
              </Field>
              <Field
                title={`${collect ? tr('Amount per wallet', 'Số lượng mỗi ví') : tr('Shared amount', 'Số tiền chung')} · ${custom ? 'Token' : chain.unit}`}
              >
                <input
                  inputMode="decimal"
                  required={collect}
                  placeholder={collect ? '0.00' : tr('Optional', 'Không bắt buộc')}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </Field>
              <div className="row spread transferTotal" aria-live="polite">
                <small>
                  {count}/20 {collect ? tr('senders', 'ví gửi') : tr('recipients', 'ví nhận')}
                </small>
                {issue ? (
                  <small className="red">{issue}</small>
                ) : (
                  <b className="break">
                    {tr('Total', 'Tổng')} · {total}
                  </b>
                )}
              </div>
              <Submit>
                {tr('Simulate & review', 'Mô phỏng và kiểm tra')} <ArrowRight size={16} />
              </Submit>
            </Form>
          )}
        </div>
      )}
    </Dialog>
  )
}
