import type { Add } from './model'
import { normalize } from './address'
import bs58 from 'bs58'

export async function solKey(input: string | Uint8Array) {
  const { createKeyPairSignerFromPrivateKeyBytes, getAddressEncoder } = await import('@solana/kit')
  let bytes: Uint8Array
  if (typeof input !== 'string') bytes = input
  else if (input.startsWith('[')) {
    const values = JSON.parse(input)
    if (!Array.isArray(values) || !values.every((n) => Number.isInteger(n) && n >= 0 && n <= 255))
      throw Error()
    bytes = Uint8Array.from(values)
  } else bytes = bs58.decode(input)
  if (bytes.length !== 32 && bytes.length !== 64) throw Error()
  const signer = await createKeyPairSignerFromPrivateKeyBytes(bytes.slice(0, 32))
  const full = new Uint8Array(64)
  full.set(bytes.subarray(0, 32))
  full.set(getAddressEncoder().encode(signer.address), 32)
  if (bytes.length === 64 && !bytes.every((n, i) => n === full[i])) throw Error()
  return { signer, secret: bs58.encode(full), address: String(signer.address) }
}

export async function makeKeys({ mode, input = '', count, start, family }: Add) {
  const phrase = input.trim().normalize('NFKD').replace(/\s+/g, ' ')
  const lines =
    mode === 'create' || mode === 'phrase'
      ? []
      : input
          .trim()
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean)
  const size = mode === 'create' || mode === 'phrase' ? count : lines.length
  if (
    !Number.isInteger(size) ||
    size < 1 ||
    size > 150 ||
    !Number.isInteger(start) ||
    start < 0 ||
    start > 1000000
  )
    throw Error('Enter 1–150 wallets and a valid starting index.')
  if (mode === 'phrase') {
    const [{ validateMnemonic }, { wordlist }] = await Promise.all([
      import('@scure/bip39'),
      import('@scure/bip39/wordlists/english'),
    ])
    if (!validateMnemonic(phrase, wordlist)) throw Error('Invalid English recovery phrase or checksum.')
  }
  const result: { address: string; secret: string }[] = []
  if (mode === 'watch') {
    for (const value of lines) result.push({ address: await normalize(value, family), secret: '' })
  } else if (family === 'evm') {
    const { makeEvmKeys } = await import('./evmKeys')
    return makeEvmKeys(mode === 'phrase' ? phrase : '', lines, size, start)
  } else {
    const root =
      mode === 'phrase'
        ? (await import('micro-key-producer/slip10.js')).HDKey.fromMasterSeed(
            await (await import('@scure/bip39')).mnemonicToSeed(phrase),
          )
        : null
    for (let i = 0; i < size; i++) {
      try {
        const { address, secret } = await solKey(
          root
            ? root.derive(`m/44'/501'/${start + i}'/0'`).privateKey
            : mode === 'create'
              ? crypto.getRandomValues(new Uint8Array(32))
              : lines[i],
        )
        result.push({ address, secret })
      } catch {
        throw Error(`Invalid Solana key at row ${i + 1}. Use base58 or a byte array.`)
      }
    }
  }
  return result
}
