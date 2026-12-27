import { getAddress, isAddress, ZeroAddress } from 'ethers'

export function normalizeEvm(text: string) {
  if (/^0x[0-9a-f]{40}$/i.test(text) && isAddress(text) && getAddress(text) !== ZeroAddress)
    return getAddress(text)
  throw Error('Invalid EVM address.')
}
