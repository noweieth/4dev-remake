import { decimal, units } from './model'

// Keep the remainder in base units. No wallet receives a rounded-up copy of the whole budget.
export function buyAmounts(amount: string, count: number, decimals: number, split: boolean) {
  const value = units(amount, decimals)
  if (!Number.isInteger(count) || count < 1 || count > 20) throw Error('Choose 1–20 wallets.')
  const n = BigInt(count)
  const total = split ? value : value * n
  if (total < n) throw Error('Budget is too small for this many wallets.')
  const each = total / n,
    extra = total % n
  const amounts = Array.from({ length: count }, (_, i) =>
    decimal(each + (BigInt(i) < extra ? 1n : 0n), decimals),
  )
  return { amounts, total: decimal(total, decimals) }
}

export function percentTotal(values: string[], percent: string, decimals: number) {
  const pct = units(percent, 2)
  if (pct > 10000n) throw Error('Invalid percentage.')
  return decimal(
    values.reduce((sum, v) => sum + (v === '0' ? 0n : (units(v, decimals) * pct) / 10000n), 0n),
    decimals,
  )
}
