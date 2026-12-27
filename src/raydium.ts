import {
  AccountRole,
  address,
  createNoopSigner,
  generateKeyPairSigner,
  getProgramDerivedAddress,
  type Address,
  type Instruction,
} from '@solana/kit'
import { getCreateAccountInstruction } from '@solana-program/system'
import {
  getCloseAccountInstruction,
  getCreateAssociatedTokenIdempotentInstruction,
  getInitializeAccount3Instruction,
  TOKEN_PROGRAM_ADDRESS as TOKEN,
} from '@solana-program/token'
import bs58 from 'bs58'
import { rpc } from './rpc'
import type { Swap } from './model'

// Raydium SDK v2: liquidity.swapBaseInV2Instruction and cpmm.makeSwapCpmmBaseInInstruction.
// Discovery supplies only an account address. The transaction is always built locally.
const AMM = address('675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8')
const CPMM = address('CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C')
const SOL = address('So11111111111111111111111111111111111111112')
const AUTH = address('GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL')
type PoolInfo = { id: string; programId: string; tvl: number }
type Encoded = { owner: string; data: [string, string] }
const bytes = (acc: Encoded) => Uint8Array.from(atob(acc.data[0]), (x) => x.charCodeAt(0))
const keyAt = (buf: Uint8Array, n: number) => address(bs58.encode(buf.slice(n, n + 32)))
const readonly = (address: Address) => ({ address, role: AccountRole.READONLY })
const writable = (address: Address) => ({ address, role: AccountRole.WRITABLE })

export async function findPool(url: string, mint: Address) {
  if (mint === SOL) throw Error('Choose a token paired with SOL.')
  const res = await fetch(
    `https://api-v3.raydium.io/pools/info/mint?mint1=${SOL}&mint2=${mint}&poolType=standard&poolSortField=liquidity&sortType=desc&pageSize=20&page=1`,
    { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(9000) },
  )
  if (!res.ok) throw Error('Raydium pool lookup is unavailable.')
  const payload = (await res.json()) as { data?: { data?: PoolInfo[] } }
  const match = payload.data?.data?.find(
    (p) => [String(AMM), String(CPMM)].includes(p.programId) && p.tvl > 0,
  )
  if (!match) throw Error('No direct Raydium AMM v4 or CPMM pool paired with SOL.')
  const id = address(match.id)
  const { value: pool } = await rpc<{ value: Encoded | null }>(url, 'getAccountInfo', [
    id,
    { encoding: 'base64', commitment: 'confirmed' },
  ])
  if (!pool || pool.owner !== match.programId || ![String(AMM), String(CPMM)].includes(pool.owner))
    throw Error('Cannot verify the pool program.')
  const raw = bytes(pool),
    classic = pool.owner === AMM
  if (classic ? raw.length !== 752 : raw.length < 328) throw Error('Unexpected pool layout.')
  const vaultA = keyAt(raw, classic ? 336 : 72),
    vaultB = keyAt(raw, classic ? 368 : 104)
  const mintA = keyAt(raw, classic ? 400 : 168),
    mintB = keyAt(raw, classic ? 432 : 200)
  if (!((mintA === mint && mintB === SOL) || (mintA === SOL && mintB === mint)))
    throw Error('Unexpected pool assets.')
  if (!classic && (keyAt(raw, 232) !== TOKEN || keyAt(raw, 264) !== TOKEN))
    throw Error('Pool requires a different token program.')
  const auth = classic
    ? (
        await getProgramDerivedAddress({
          programAddress: AMM,
          seeds: [new TextEncoder().encode('amm authority')],
        })
      )[0]
    : AUTH
  return {
    id,
    classic,
    auth,
    vaultA,
    vaultB,
    mintA,
    mintB,
    config: keyAt(raw, 8),
    observation: keyAt(raw, 296),
  }
}

export function tokenAmount(acc: Encoded | null, mint: Address, owner: Address) {
  if (!acc || acc.owner !== TOKEN) throw Error('RPC could not verify the output token account.')
  const raw = bytes(acc)
  if (raw.length !== 165 || keyAt(raw, 0) !== mint || keyAt(raw, 32) !== owner)
    throw Error('Unexpected token account or recipient.')
  return new DataView(raw.buffer).getBigUint64(64, true)
}

export async function buildSwap(
  url: string,
  pool: Awaited<ReturnType<typeof findPool>>,
  owner: Address,
  userToken: Address,
  swap: Swap,
  amount: bigint,
  rent: bigint,
  encode: (instructions: Instruction[]) => string,
) {
  const { id, classic, auth, config, observation, vaultA, vaultB, mintA, mintB } = pool
  const payer = createNoopSigner(owner),
    buy = swap.side === 'buy',
    mint = address(swap.token)
  const temp = await generateKeyPairSigner(),
    wrapped = temp.address
  const existing = (
    await rpc<{ value: Encoded | null }>(url, 'getAccountInfo', [
      userToken,
      { encoding: 'base64', commitment: 'confirmed' },
    ])
  ).value
  const balance = existing ? tokenAmount(existing, mint, owner) : 0n
  if (!buy && balance < amount) throw Error('Insufficient SPL token balance.')
  if (rent <= 0n || rent > 10000000n) throw Error('Unexpected token account rent.')
  const setup: Instruction[] = [
    getCreateAccountInstruction({
      payer,
      newAccount: temp,
      lamports: rent + (buy ? amount : 0n),
      space: 165n,
      programAddress: TOKEN,
    }),
    getInitializeAccount3Instruction({ account: wrapped, mint: SOL, owner }),
  ]
  if (buy)
    setup.push(
      getCreateAssociatedTokenIdempotentInstruction({
        payer,
        ata: userToken,
        owner,
        mint,
        tokenProgram: TOKEN,
      }),
    )
  const source = buy ? wrapped : userToken,
    dest = buy ? userToken : wrapped
  const input = buy ? SOL : mint,
    output = buy ? mint : SOL
  const ownerMeta = { address: owner, role: AccountRole.READONLY_SIGNER }
  function instruction(minimum: bigint): Instruction {
    const discriminator = classic ? [16] : [143, 190, 90, 218, 196, 30, 51, 222]
    const data = new Uint8Array(discriminator.length + 16)
    data.set(discriminator)
    const view = new DataView(data.buffer)
    view.setBigUint64(discriminator.length, amount, true)
    view.setBigUint64(discriminator.length + 8, minimum, true)
    const accounts = classic
      ? [
          readonly(TOKEN),
          writable(id),
          readonly(auth),
          writable(vaultA),
          writable(vaultB),
          writable(source),
          writable(dest),
          ownerMeta,
        ]
      : [
          ownerMeta,
          readonly(auth),
          readonly(config),
          writable(id),
          writable(source),
          writable(dest),
          writable(input === mintA ? vaultA : vaultB),
          writable(input === mintB ? vaultA : vaultB),
          readonly(TOKEN),
          readonly(TOKEN),
          readonly(input),
          readonly(output),
          writable(observation),
        ]
    return { programAddress: classic ? AMM : CPMM, accounts, data }
  }
  // This unsigned simulation only measures the balance delta. It is never signed or sent.
  const simulation = await rpc<{ value: { err: unknown; accounts?: Encoded[] } }>(
    url,
    'simulateTransaction',
    [
      encode([...setup, instruction(1n)]),
      {
        encoding: 'base64',
        commitment: 'confirmed',
        sigVerify: false,
        accounts: { encoding: 'base64', addresses: [dest] },
      },
    ],
  )
  if (simulation.value.err || !simulation.value.accounts?.[0])
    throw Error('Raydium quote failed. Check liquidity, balances, rent and RPC simulation support.')
  const received = tokenAmount(simulation.value.accounts[0], output, owner) - (buy ? balance : 0n)
  const minimum = (received * BigInt(10000 - swap.slippage)) / 10000n
  if (minimum <= 0n) throw Error('No positive minimum output. Trade cancelled.')
  return {
    instructions: [
      ...setup,
      instruction(minimum),
      getCloseAccountInstruction({ account: wrapped, destination: owner, owner: payer }),
    ],
    extraSigner: temp.keyPair,
    received,
    minimum,
    deposit: existing ? 0n : rent,
  }
}
