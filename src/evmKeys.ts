import { HDNodeWallet, Wallet, hexlify, randomBytes } from 'ethers'

export function makeEvmKeys(phrase: string, lines: string[], size: number, start: number) {
  const root = phrase ? HDNodeWallet.fromPhrase(phrase, '', "m/44'/60'/0'/0") : null
  return Array.from({ length: size }, (_, i) => {
    try {
      const wallet = root
        ? root.deriveChild(start + i)
        : new Wallet(lines.length ? lines[i] : hexlify(randomBytes(32)))
      return { address: wallet.address, secret: wallet.privateKey }
    } catch {
      throw Error(`Invalid EVM private key at row ${i + 1}.`)
    }
  })
}
