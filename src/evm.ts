import { Interface, Wallet, getAddress, keccak256, toQuantity } from 'ethers'
import { decimal, units, wrappedNative, type Chain, type Intent, type Swap, type Transfer } from './model'
import { grouped, rpc } from './rpc'
import type { Prepared } from './transact'

const erc = new Interface([
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address,address) view returns (uint256)',
  'function approve(address,uint256) returns (bool)',
  'function transfer(address,uint256) returns (bool)',
])
const multicall = '0xcA11bde05977b3631167028862bE2a173976CA11'
const mc = new Interface([
  'function aggregate3((address target,bool allowFailure,bytes callData)[]) payable returns ((bool success,bytes returnData)[])',
  'function getEthBalance(address) view returns (uint256)',
])
const router = new Interface([
  'function WETH() view returns (address)',
  'function getAmountsOut(uint256,address[]) view returns (uint256[])',
  'function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256,address[],address,uint256) payable',
  'function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256,uint256,address[],address,uint256)',
])
const v2: Record<string, string> = {
  bsc: '0x10ed43c718714eb63d5aa57b78b54704e256024e',
  ethereum: '0x7a250d5630b4cf539739df2c5dacb4c659f2488d',
  base: '0x4752ba5dbc23f44d87826276bf6fd6b1c372ad24',
  arbitrum: '0x4752ba5dbc23f44d87826276bf6fd6b1c372ad24',
  robinhood: '0x89e5db8b5aa49aa85ac63f691524311aeb649eba',
}
export async function readBalances(
  c: Chain,
  url: string,
  addresses: string[],
  token: string,
  signal?: AbortSignal,
  batchDecimals?: number,
) {
  const call = (to: string, data: string) => rpc<string>(url, 'eth_call', [{ to, data }, 'latest'], signal)
  const decimals = token
    ? (batchDecimals ?? Number(BigInt(await call(token, erc.encodeFunctionData('decimals')))))
    : 18
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) throw Error('Unsupported token decimals.')
  const symbol = token ? 'ERC-20' : c.unit
  const raw = await grouped(addresses, 75, async (owners) => {
    const calls = owners.map((a) => [
      token || multicall,
      false,
      token ? erc.encodeFunctionData('balanceOf', [a]) : mc.encodeFunctionData('getEthBalance', [a]),
    ])
    if (calls.length > 1) {
      try {
        const data = await call(multicall, mc.encodeFunctionData('aggregate3', [calls]))
        const result: { success: boolean; returnData: string }[] = mc.decodeFunctionResult(
          'aggregate3',
          data,
        )[0]
        if (result.length === calls.length && result.every((r) => r.success))
          return result.map((r) => BigInt(r.returnData))
      } catch {
        signal?.throwIfAborted()
        /* Some networks do not deploy Multicall3. */
      }
    }
    return grouped(owners, 5, async (batch) =>
      Promise.all(
        batch.map(async (owner) =>
          BigInt(
            token
              ? await call(token, erc.encodeFunctionData('balanceOf', [owner]))
              : await rpc<string>(url, 'eth_getBalance', [owner, 'latest'], signal),
          ),
        ),
      ),
    )
  })
  return { raw, symbol, decimals }
}

type Target = {
  to: string
  data: string
  value: bigint
  action: string
  note?: string
  label: string
  minimum?: Prepared['minimum']
}
async function trade(
  c: Chain,
  url: string,
  t: Transfer,
  s: Swap,
  decimals: number,
  wrapped: string,
): Promise<Target> {
  const buy = s.side === 'buy',
    amount = units(t.amount, buy ? 18 : decimals)
  const label = `${t.amount} ${buy ? c.unit : 'ERC-20'}`
  const expiry = Math.floor(Date.now() / 1000) + 180
  const to = getAddress(v2[c.id]),
    route = c.id === 'bsc' ? 'PancakeSwap V2' : 'Uniswap V2'
  const path = buy ? [wrapped, s.token] : [s.token, wrapped]
  let estimated: bigint
  try {
    const data = router.encodeFunctionData('getAmountsOut', [amount, path])
    const result = await rpc<string>(url, 'eth_call', [{ to, data }, 'latest'])
    const [amounts] = router.decodeFunctionResult('getAmountsOut', result)
    if (amounts.length !== 2 || amounts[0] !== amount) throw Error()
    estimated = amounts[1]
  } catch {
    throw Error(`No ${route} quote. Check the direct pool, token and RPC.`)
  }
  const minimum = (estimated * BigInt(10000 - s.slippage)) / 10000n
  if (minimum <= 0n) throw Error('Invalid minimum output.')
  if (!buy) {
    const data = erc.encodeFunctionData('allowance', [t.from, to])
    const current = BigInt(await rpc<string>(url, 'eth_call', [{ to: s.token, data }, 'latest']))
    if (current < amount) {
      const reset = current > 0n
      return {
        to: s.token,
        value: 0n,
        data: erc.encodeFunctionData('approve', [to, reset ? 0n : amount]),
        action: reset ? 'Reset allowance' : 'Approve',
        label: reset ? '0 ERC-20' : label,
        note: `Spender: ${to}. Only the allowance will change. Wait for confirmation and review the swap again.`,
      }
    }
  }
  const data = buy
    ? router.encodeFunctionData('swapExactETHForTokensSupportingFeeOnTransferTokens', [
        minimum,
        path,
        t.from,
        expiry,
      ])
    : router.encodeFunctionData('swapExactTokensForETHSupportingFeeOnTransferTokens', [
        amount,
        minimum,
        path,
        t.from,
        expiry,
      ])
  const fmt = (n: bigint) => `${decimal(n, buy ? decimals : 18)} ${buy ? 'ERC-20' : c.unit}`
  return {
    to,
    data,
    label,
    value: buy ? amount : 0n,
    action: buy ? 'Buy' : 'Sell',
    minimum: { amount: minimum, decimals: buy ? decimals : 18, symbol: buy ? 'ERC-20' : c.unit },
    note: `${route} · Estimated: ${fmt(estimated)} · Minimum: ${fmt(minimum)} · Slippage ${s.slippage / 100}%`,
  }
}

export async function plan(c: Chain, url: string, { transfers, token, swap }: Intent) {
  const owners = [...new Set(transfers.map((t) => t.from))]
  const contract = swap?.token || token
  const [native, asset, price] = await Promise.all([
    readBalances(c, url, owners, ''),
    contract ? readBalances(c, url, owners, contract) : null,
    rpc<string>(url, 'eth_gasPrice'),
  ])
  const gasPrice = BigInt(price)
  if (gasPrice < 1n) throw Error('Invalid gas price.')
  let wrapped = ''
  if (swap) {
    if (!v2[c.id]) throw Error('No direct V2 router for this network.')
    const data = router.encodeFunctionData('WETH')
    const result = await rpc<string>(url, 'eth_call', [{ to: v2[c.id], data }, 'latest'])
    wrapped = router.decodeFunctionResult('WETH', result)[0]
    if (wrapped.toLowerCase() !== wrappedNative[c.id])
      throw Error('Unexpected wrapped native token. Stopped for safety.')
    if (wrapped === contract) throw Error('Choose a token paired with the native asset.')
  }
  const nonces = new Map<string, number>()
  const pending = await grouped(owners, 5, (group) =>
    Promise.all(group.map((a) => rpc<string>(url, 'eth_getTransactionCount', [a, 'pending']))),
  )
  owners.forEach((owner, i) => nonces.set(owner, Number(pending[i])))
  // Assign consecutive nonces in input order before starting concurrent simulations.
  const rows = transfers.map((t) => {
    const nonce = nonces.get(t.from)!
    if (!Number.isSafeInteger(nonce) || nonce < 0) throw Error('Invalid pending nonce.')
    nonces.set(t.from, nonce + 1)
    return { t, nonce }
  })
  const calls = await grouped(rows, 4, (batch) =>
    Promise.all(
      batch.map(async ({ t, nonce }): Promise<Prepared> => {
        const i = owners.indexOf(t.from)
        const amount = units(t.amount, swap?.side === 'buy' ? 18 : (asset?.decimals ?? 18))
        if (asset && swap?.side !== 'buy' && (asset.raw[i] -= amount) < 0n)
          throw Error('Insufficient token balance.')
        const target: Target = swap
          ? await trade(c, url, t, swap, asset!.decimals, wrapped)
          : {
              to: token || t.to,
              data: token ? erc.encodeFunctionData('transfer', [t.to, amount]) : '0x',
              value: token ? 0n : amount,
              label: `${t.amount} ${asset?.symbol || c.unit}`,
              action: 'Send',
            }
        const { to, value, data, note, action } = target
        const tx = { from: t.from, to, value: toQuantity(value), data, gasPrice: toQuantity(gasPrice) }
        const [simulation, gas] = await Promise.all([
          rpc<string>(url, 'eth_call', [tx, 'latest']),
          rpc<string>(url, 'eth_estimateGas', [tx]),
        ])
        if (
          ['Send', 'Approve', 'Reset allowance'].includes(action) &&
          contract &&
          simulation !== '0x' &&
          BigInt(simulation) !== 1n
        )
          throw Error('Token contract refused the operation.')
        const gasLimit = (BigInt(gas) * 120n + 99n) / 100n
        const fee = gasLimit * gasPrice
        if ((native.raw[i] -= value + fee) < 0n) throw Error(`Insufficient ${c.unit} for amount and gas.`)
        return {
          fee,
          input:
            swap && !target.minimum
              ? undefined
              : {
                  amount,
                  decimals: swap?.side === 'buy' ? 18 : (asset?.decimals ?? 18),
                  symbol: swap?.side === 'buy' ? c.unit : asset?.symbol || c.unit,
                },
          minimum: target.minimum,
          row: {
            from: t.from,
            to: swap ? to : t.to,
            amount: target.label,
            fee: `${decimal(fee, 18)} ${c.unit}`,
            action,
            note,
          },
          async sign(secret) {
            const signer = new Wallet(secret)
            if (signer.address !== t.from) throw Error('Signer mismatch.')
            const raw = await signer.signTransaction({
              type: 0,
              chainId: Number(c.network),
              to,
              data,
              value,
              gasPrice,
              gasLimit,
              nonce,
            })
            const hash = keccak256(raw)
            return {
              hash,
              async send() {
                if ((await rpc(url, 'eth_sendRawTransaction', [raw])) !== hash)
                  throw Error('Unexpected transaction hash.')
              },
            }
          },
        }
      }),
    ),
  )
  // An approval and a trade always require separate user reviews.
  const needed = calls.filter((t) => ['Approve', 'Reset allowance'].includes(t.row.action))
  return needed.length ? needed : calls
}
