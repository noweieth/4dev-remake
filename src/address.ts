import type { Family } from './model'

export async function normalize(input: string, family: Family): Promise<string> {
  const text = input.trim()
  if (family === 'evm') {
    const { normalizeEvm } = await import('./evmAddress')
    return normalizeEvm(text)
  }
  const { isAddress } = await import('@solana/kit')
  if (isAddress(text) && text !== '11111111111111111111111111111111') return text
  throw Error('Invalid Solana address.')
}
