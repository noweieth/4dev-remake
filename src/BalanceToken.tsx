import { useRef, useState } from 'react'
import { ChevronDown, Coins } from 'lucide-react'
import { Dialog, useHub } from './ui'
import { popular, useBalances } from './Balances'
import { short } from './model'
import { normalize } from './address'
import { TokenField } from './TokenField'

export function BalanceToken({
  choose,
  label,
}: {
  choose?: (token: string, name?: string) => void
  label?: string
}) {
  const funds = useBalances()
  const { chain, tr, run, clearNotice } = useHub()
  const [opened, show] = useState(false),
    [draft, edit] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const title = tr('Balance token', 'Token theo dõi')
  const select = (address: string, name?: string) => {
    ;(choose ?? funds.choose)(address, name)
    show(false)
  }
  return (
    <>
      <button
        className="balanceToken"
        aria-label={title}
        title={funds.token || title}
        onClick={() => {
          clearNotice()
          edit('')
          show(true)
        }}
      >
        <Coins size={14} />
        <span>{funds.token ? label || funds.symbol : tr('Choose token', 'Chọn token')}</span>
        <ChevronDown size={13} />
      </button>
      {opened && (
        <Dialog title={title + ' · ' + chain.name} onDismiss={() => show(false)}>
          <div className="stack balancePicker">
            {funds.token && (
              <div className="result">
                <b>{label || funds.symbol}</b> <code>{funds.token}</code>
              </div>
            )}
            <TokenField
              input={input}
              draft={draft}
              token=""
              edit={edit}
              choose={select}
              refresh={() => {}}
              symbol=""
              loading={false}
            />
            <div className="row">
              {popular[chain.id]?.map(([name, a]) => (
                <button
                  key={a}
                  title={a}
                  className="secondary"
                  onClick={() => run(async () => select(await normalize(a, chain.family), name))}
                >
                  {name} · {short(a, 4)}
                </button>
              ))}
              {funds.token && (
                <button className="link" onClick={() => select('')}>
                  {tr('Clear token', 'Bỏ token')}
                </button>
              )}
            </div>
            <small>
              {funds.count
                ? tr(
                    `Updates token balances for the ${funds.count} wallets in the last request.`,
                    `Cập nhật số dư token cho ${funds.count} ví trong lần tải gần nhất.`,
                  )
                : tr(
                    'Choose a token, then fetch balances to see both columns.',
                    'Chọn token rồi bấm Tải số dư để xem cả hai cột.',
                  )}
            </small>
          </div>
        </Dialog>
      )}
    </>
  )
}
