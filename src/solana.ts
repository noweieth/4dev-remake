import {
  address,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  createNoopSigner,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransaction,
  type Instruction,
} from '@solana/kit'
import { getTransferSolInstruction } from '@solana-program/system'
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstruction,
  getTransferCheckedInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from '@solana-program/token'
import { solKey } from './keys'
import { decimal, units, type Chain, type Intent } from './model'
import { grouped, rpc } from './rpc'
import type { Prepared } from './transact'

type Info = {
  owner: string
  lamports: number
  data: {
    parsed?: {
      type: string
      info: { decimals: number; tokenAmount: { amount: string }; mint: string; owner: string }
    }
  }
}
async function accounts(url: string, keys: string[], signal?: AbortSignal) {
  return grouped(keys, 100, async (group) => {
    const result = await rpc<{ value: (Info | null)[] }>(
      url,
      'getMultipleAccounts',
      [group, { encoding: 'jsonParsed', commitment: 'confirmed' }],
      signal,
    )
    if (result.value.length !== group.length) throw Error('Incomplete RPC response.')
    return result.value
  })
}
async function mintDecimals(url: string, mint: string, signal?: AbortSignal) {
  const [data] = await accounts(url, [mint], signal)
  if (!data || data.owner !== TOKEN_PROGRAM_ADDRESS || data.data.parsed?.type !== 'mint')
    throw Error('Use a valid SPL Token mint on this network (classic token program only).')
  const decimals = data.data.parsed.info.decimals
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) throw Error('Unsupported token decimals.')
  return decimals
}
async function ata(mint: string, owner: string) {
  return (
    await findAssociatedTokenPda({
      mint: address(mint),
      owner: address(owner),
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
    })
  )[0]
}
export async function readBalances(
  c: Chain,
  url: string,
  addresses: string[],
  token: string,
  signal?: AbortSignal,
  batchDecimals?: number,
) {
  const decimals = token ? (batchDecimals ?? (await mintDecimals(url, token, signal))) : 9
  const keys = token ? await Promise.all(addresses.map((owner) => ata(token, owner))) : addresses
  const raw = (await accounts(url, keys, signal)).map((acc, i) => {
    if (!acc) return 0n
    if (token) {
      if (
        acc.owner !== TOKEN_PROGRAM_ADDRESS ||
        acc.data.parsed?.info.mint !== token ||
        acc.data.parsed.info.owner !== addresses[i]
      )
        throw Error('Unexpected token account.')
      return BigInt(acc.data.parsed.info.tokenAmount.amount)
    }
    if (!Number.isSafeInteger(acc.lamports)) throw Error('RPC returned an imprecise balance.')
    return BigInt(acc.lamports)
  })
  return { raw, symbol: token ? 'SPL' : c.unit, decimals }
}
export async function plan(c: Chain, url: string, { transfers, token, swap }: Intent): Promise<Prepared[]> {
  if (swap && c.id !== 'solana') throw Error('Raydium is only available on Solana mainnet.')
  const owners = Array.from(new Set(transfers.map((t) => t.from)))
  const native = await readBalances(c, url, owners, '')
  const asset =
    token || swap?.side === 'sell' ? await readBalances(c, url, owners, swap?.token || token) : native
  const raydium = swap ? await import('./raydium') : null
  const pool = swap && raydium ? await raydium.findPool(url, address(swap.token)) : null
  const outputDecimals = swap?.side === 'buy' ? await mintDecimals(url, swap.token) : 9
  const { value: expires } = await rpc<{ value: { blockhash: string; lastValidBlockHeight: number } }>(
    url,
    'getLatestBlockhash',
    [{ commitment: 'confirmed' }],
  )
  const recipientAccounts = swap
    ? []
    : await accounts(url, await Promise.all(transfers.map((t) => (token ? ata(token, t.to) : t.to))))
  const rent =
    swap || (token && recipientAccounts.some((a) => !a))
      ? BigInt(await rpc<number>(url, 'getMinimumBalanceForRentExemption', [165]))
      : 0n
  const planned = await grouped(
    transfers.map((t, i) => ({ t, i })),
    4,
    async (rows) =>
      Promise.all(
        rows.map(async ({ t, i }) => {
          const sender = address(t.from),
            to = pool?.id || address(t.to),
            payer = createNoopSigner(sender)
          const amount = units(t.amount, asset.decimals)
          if (amount > 0xffffffffffffffffn) throw Error('Amount exceeds Solana limits.')
          const instructions: Instruction[] = []
          const makeTx = (list: Instruction[]) =>
            compileTransaction(
              pipe(
                createTransactionMessage({ version: 0 }),
                (m) => setTransactionMessageFeePayer(sender, m),
                (m) =>
                  setTransactionMessageLifetimeUsingBlockhash(
                    {
                      blockhash: blockhash(expires.blockhash),
                      lastValidBlockHeight: BigInt(expires.lastValidBlockHeight),
                    },
                    m,
                  ),
                (m) => appendTransactionMessageInstructions(list, m),
              ),
            )
          let extra: CryptoKeyPair | undefined,
            minimum: Prepared['minimum'],
            swapNote = '',
            deposit = token && !recipientAccounts[i] ? rent : 0n
          if (swap && pool && raydium) {
            const trade = await raydium.buildSwap(
              url,
              pool,
              sender,
              await ata(swap.token, t.from),
              swap,
              amount,
              rent,
              (list) => getBase64EncodedWireTransaction(makeTx(list)),
            )
            instructions.push(...trade.instructions)
            extra = trade.extraSigner
            deposit = trade.deposit
            const symbol = swap.side === 'buy' ? 'SPL' : 'SOL'
            minimum = { amount: trade.minimum, decimals: outputDecimals, symbol }
            swapNote = `Raydium ${pool.classic ? 'AMM v4' : 'CPMM'} · Estimated ${decimal(trade.received, outputDecimals)} ${symbol} · Minimum ${decimal(trade.minimum, outputDecimals)} ${symbol} · Slippage ${swap.slippage / 100}%`
          } else if (token) {
            const mint = address(token),
              destination = await ata(token, t.to)
            instructions.push(
              getCreateAssociatedTokenIdempotentInstruction({
                payer,
                ata: destination,
                owner: to,
                mint,
                tokenProgram: TOKEN_PROGRAM_ADDRESS,
              }),
            )
            instructions.push(
              getTransferCheckedInstruction({
                source: await ata(token, t.from),
                mint,
                destination,
                authority: payer,
                amount,
                decimals: asset.decimals,
              }),
            )
          } else {
            if (recipientAccounts[i] && recipientAccounts[i]?.owner !== '11111111111111111111111111111111')
              throw Error('Use a regular Solana wallet as recipient.')
            instructions.push(getTransferSolInstruction({ source: payer, destination: to, amount }))
          }
          const tx = makeTx(instructions)
          const [price, simulation] = await Promise.all([
            rpc<{ value: number | null }>(url, 'getFeeForMessage', [
              btoa(String.fromCharCode(...tx.messageBytes)),
              { commitment: 'confirmed' },
            ]),
            rpc<{ value: { err: unknown } }>(url, 'simulateTransaction', [
              getBase64EncodedWireTransaction(tx),
              { encoding: 'base64', sigVerify: false, commitment: 'confirmed' },
            ]),
          ])
          if (simulation.value.err || price.value == null)
            throw Error('Simulation failed. Check your SOL, token balance, rent and recipient.')
          const fee = BigInt(price.value) + deposit
          const call: Prepared = {
            fee,
            input: { amount, decimals: asset.decimals, symbol: asset.symbol },
            minimum,
            row: {
              ...t,
              to,
              amount: `${t.amount} ${asset.symbol}`,
              action: swap ? (swap.side === 'buy' ? 'Buy' : 'Sell') : 'Send',
              fee: `${decimal(fee, 9)} SOL`,
              note: swapNote + (deposit ? ' Includes token account rent.' : ''),
            },
            async sign(secret) {
              const { signer } = await solKey(secret)
              if (signer.address !== sender) throw Error('Signer mismatch.')
              const signed = await signTransaction(extra ? [signer.keyPair, extra] : [signer.keyPair], tx)
              const hash = String(getSignatureFromTransaction(signed))
              return {
                hash,
                async send() {
                  const id = await rpc(url, 'sendTransaction', [
                    getBase64EncodedWireTransaction(signed),
                    { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 2 },
                  ])
                  if (hash !== id) throw Error('Signature mismatch.')
                },
              }
            },
          }
          const owner = owners.indexOf(t.from)
          asset.raw[owner] -= amount
          native.raw[owner] -= fee
          if (asset.raw[owner] < 0n || native.raw[owner] < 0n)
            throw Error('Insufficient funds for the full batch, including rent and fees.')
          return call
        }),
      ),
  )
  return planned
}
