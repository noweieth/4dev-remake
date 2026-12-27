export type Family = 'evm' | 'sol'
export const wrappedNative: Record<string, string> = {
  solana: 'So11111111111111111111111111111111111111112',
  bsc: '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c',
  ethereum: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2',
  base: '0x4200000000000000000000000000000000000006',
  arbitrum: '0x82af49447d8a07e3bd95bd0d56f35241523fbab1',
  robinhood: '0x0bd7d308f8e1639fab988df18a8011f41eacad73',
}
export type Chain = {
  id: string
  name: string
  icon: string
  family: Family
  network: number | string
  rpc: string
  explorer: string
  unit: string
  decimals: number
  test?: boolean
}
const evm = (
  id: string,
  name: string,
  icon: string,
  network: number,
  rpc: string,
  explorer: string,
  unit = 'ETH',
  test = false,
): Chain => ({
  id,
  name,
  icon,
  family: 'evm',
  network,
  rpc: `https://${rpc}`,
  explorer: `https://${explorer}`,
  unit,
  decimals: 18,
  test,
})
const sol = (test: boolean): Chain => ({
  id: test ? 'devnet' : 'solana',
  name: test ? 'Solana Devnet' : 'Solana',
  icon: 'sol.svg',
  family: 'sol',
  test,
  network: test
    ? 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG'
    : '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
  rpc: test ? 'https://api.devnet.solana.com' : 'https://solana-rpc.publicnode.com',
  explorer: 'https://explorer.solana.com',
  unit: 'SOL',
  decimals: 9,
})
export const chains = [
  sol(false),
  evm('bsc', 'BNB Chain', 'bnb.svg', 56, 'bsc-rpc.publicnode.com', 'bscscan.com', 'BNB'),
  evm('ethereum', 'Ethereum', 'eth.svg', 1, 'ethereum-rpc.publicnode.com', 'etherscan.io'),
  evm('base', 'Base', 'base.svg', 8453, 'base-rpc.publicnode.com', 'basescan.org'),
  evm('arbitrum', 'Arbitrum', 'arb.svg', 42161, 'arbitrum-one-rpc.publicnode.com', 'arbiscan.io'),
  evm('optimism', 'Optimism', 'op.svg', 10, 'optimism-rpc.publicnode.com', 'optimistic.etherscan.io'),
  evm(
    'avalanche',
    'Avalanche',
    'avax.svg',
    43114,
    'avalanche-c-chain-rpc.publicnode.com',
    'snowtrace.io',
    'AVAX',
  ),
  evm('monad', 'Monad', 'mon.svg', 143, 'rpc.monad.xyz', 'monadscan.com', 'MON'),
  evm('hyperevm', 'HyperEVM', 'hyper.webp', 999, 'rpc.hyperliquid.xyz/evm', 'hyperevmscan.io', 'HYPE'),
  evm('xlayer', 'X Layer', 'xlayer.png', 196, 'rpc.xlayer.tech', 'www.oklink.com/xlayer', 'OKB'),
  evm('plasma', 'Plasma', 'plasma.png', 9745, 'rpc.plasma.to', 'plasmascan.to', 'XPL'),
  evm(
    'robinhood',
    'Robinhood',
    'robinhood.svg',
    4663,
    'rpc.mainnet.chain.robinhood.com',
    'robinhoodchain.blockscout.com',
  ),
  sol(true),
  evm(
    'sepolia',
    'Sepolia',
    'eth.svg',
    11155111,
    'ethereum-sepolia-rpc.publicnode.com',
    'sepolia.etherscan.io',
    'ETH',
    true,
  ),
]
export function explorer(c: Chain, value: string, tx = false) {
  return `${c.explorer}/${tx ? 'tx' : 'address'}/${encodeURIComponent(value)}${c.id === 'devnet' ? '?cluster=devnet' : ''}`
}
export function rpcUrl(input: string) {
  let url: URL
  try {
    url = new URL(input)
  } catch {
    throw Error('Enter a valid HTTPS RPC URL.')
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash)
    throw Error('Only HTTPS endpoints without embedded credentials are supported.')
  return url.href
}
export type Wallet = {
  address: string
  name: string
  group: string
  family: Family
  pinned: boolean
  watch: boolean
  created: number
}
export type Entry = {
  hash: string
  chain: string
  from: string
  to: string
  amount: string
  action: string
  token?: string
  time: number
  status: 'pending' | 'confirmed' | 'failed' | 'unknown'
}
export type Account = { wallets: Wallet[]; history: Entry[]; backedUp: boolean }
export type Transfer = { from: string; to: string; amount: string }
export type Swap = { side: 'buy' | 'sell'; token: string; slippage: number; percent?: number }
export type Intent = { network: string; rpc: string; transfers: Transfer[]; token: string; swap?: Swap }
export type Summary = Transfer & { fee: string; action: string; note?: string }
export type Review = {
  id: string
  rows: Summary[]
  totalInput?: string
  minimumOutput?: string
  expires: number
  token: string
  totalFee: string
  rpc: string
}
export type Add = {
  mode: 'create' | 'import' | 'watch' | 'phrase'
  count: number
  start: number
  name: string
  group: string
  family: Family
  input?: string
}
export type RequestMap = {
  exists: [undefined, boolean]
  create: [string, Account]
  unlock: [string, Account]
  restore: [{ password: string; data: string }, Account]
  backup: [undefined, string]
  password: [{ old: string; next: string }, Account]
  add: [Add, Account]
  reveal: [{ address: string; password: string }, string]
  remove: [{ address: string; password: string }, Account]
  update: [Pick<Wallet, 'address' | 'name' | 'group' | 'pinned'>, Account]
  organize: [{ addresses: string[]; change: { group: string } | { pinned: boolean } }, Account]
  prepare: [Intent, Review]
  broadcast: [string, { account: Account; count: number; failure?: string }]
  refresh: [{ network: string; rpc: string }, Account]
  cancel: [string, void]
}
export function short(value: string, digits = 6) {
  return value.length > digits * 2 + 2 ? value.slice(0, digits) + '…' + value.slice(-digits) : value
}
export function units(amount: string, decimals: number) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36 || !/^\d{1,78}(\.\d+)?$/.test(amount))
    throw Error('Enter a decimal amount without spaces or separators.')
  const [a, b = ''] = amount.split('.')
  if (b.length > decimals) throw Error(`Maximum ${decimals} decimal places.`)
  const n = BigInt(a + b.padEnd(decimals, '0'))
  if (n <= 0n || n >= 2n ** 256n) throw Error('Amount is out of range.')
  return n
}
export function decimal(n: bigint, decimals: number) {
  if (!decimals) return n.toString()
  const value = n.toString().padStart(decimals + 1, '0')
  return `${value.slice(0, -decimals)}.${value.slice(-decimals)}`.replace(/0+$/, '').replace(/\.$/, '')
}
export function errorText(e: unknown) {
  return e instanceof Error ? e.message : 'Operation failed. Please try again.'
}

const helpVi: Record<string, string> = {
  'Incorrect password or damaged vault. No changes made.':
    'Mật khẩu sai hoặc kho ví bị lỗi. Dữ liệu vẫn được giữ nguyên.',
  'Invalid EVM address.': 'Địa chỉ EVM không hợp lệ. Kiểm tra 0x và 40 ký tự phía sau.',
  'Invalid Solana address.': 'Địa chỉ Solana không hợp lệ. Kiểm tra lại địa chỉ và mạng đã chọn.',
  'Wrong RPC network. Stopped for safety.': 'RPC đang kết nối sai mạng. Hãy chọn lại RPC trong Cài đặt.',
  'Insufficient token balance.': 'Có ví không đủ token. Hãy tải số dư, bỏ chọn ví thiếu hoặc giảm số lượng.',
  'Insufficient funds for the full batch, including rent and fees.':
    'Không đủ số dư cho cả lô. Hãy tính thêm phí mạng và tiền thuê tài khoản.',
  'Simulation failed. Check your SOL, token balance, rent and recipient.':
    'Mô phỏng thất bại. Kiểm tra số dư SOL, token, tiền thuê tài khoản và địa chỉ nhận.',
  'No direct Raydium AMM v4 or CPMM pool paired with SOL.':
    'Không tìm thấy pool trực tiếp với SOL trên Raydium AMM v4 hoặc CPMM.',
  'Use a valid SPL Token mint on this network (classic token program only).':
    'Kiểm tra địa chỉ mint. Hiện chỉ hỗ trợ SPL tiêu chuẩn trên mạng này.',
  'Choose a token paired with SOL.': 'Chọn token khác có cặp giao dịch với SOL.',
  'Choose a token paired with the native asset.': 'Chọn token khác có cặp giao dịch với coin gốc của mạng.',
  'Enter a decimal amount without spaces or separators.':
    'Dùng dấu chấm cho phần thập phân, ví dụ 0.05. Không nhập dấu phân cách hàng nghìn.',
  'Amount is out of range.': 'Số lượng phải lớn hơn 0 và nằm trong giới hạn cho phép.',
  'Vault changed in another tab. Lock and reopen it before continuing.':
    'Kho ví đã thay đổi ở tab khác. Hãy khóa rồi mở lại kho ví.',
}
export function localError(e: unknown, lang: string) {
  const message = errorText(e)
  if (lang !== 'vi') return message
  if (Object.hasOwn(helpVi, message)) return helpVi[message]
  if (message.startsWith('RPC failed ('))
    return 'RPC không phản hồi hoặc từ chối yêu cầu. Kiểm tra mạng và số dư, hoặc đổi RPC trong Cài đặt.'
  return message
    .replace(
      /^No (.+) quote\. Check the direct pool, token and RPC\.$/,
      'Không lấy được báo giá $1. Kiểm tra pool trực tiếp, địa chỉ token và RPC.',
    )
    .replace(/^Insufficient (\w+) for amount and gas\.$/, 'Không đủ $1 để trả cả số tiền và phí mạng.')
    .replace(
      /^Wallet (\d+) has insufficient tokens. No transaction was signed\.$/,
      'Ví thứ $1 không đủ token. Chưa có giao dịch nào được ký.',
    )
    .replace(/^Duplicate wallet at row (\d+)\. Nothing added\.$/, 'Ví ở dòng $1 bị trùng. Chưa thêm ví nào.')
}

export function searchKey(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
