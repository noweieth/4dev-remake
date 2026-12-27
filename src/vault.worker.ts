import { openDB, type DBSchema } from 'idb'
import type { Account, Entry, RequestMap, Wallet } from './model'
import { checkNetwork, network, txStatus } from './rpc'
import { prepare, type Plan } from './transact'
import { makeKeys } from './keys'
import { normalize } from './address'

type Cipher = { iv: string; ciphertext: string }
type Box = { format: '4dev-v1'; revision: string; salt: string; wrapped: Cipher; contents: Cipher }
type RecordData = { wallet: Wallet; sealed?: Cipher }
type Data = { records: RecordData[]; history: Entry[]; backedUp: boolean }
type Open = { key: CryptoKey; box: Box; data: Data }
interface DB extends DBSchema {
  vault: { key: 'local'; value: Box }
}
const db = openDB<DB>('4dev-private', 1, {
  upgrade(database) {
    database.createObjectStore('vault')
  },
})
const enc = new TextEncoder(),
  dec = new TextDecoder()
const bytes = (n: number) => crypto.getRandomValues(new Uint8Array(n))
const unpack = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
function pack(data: Uint8Array) {
  let str = ''
  for (let i = 0; i < data.length; i += 8192) str += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(str)
}
const aes = (value: Uint8Array<ArrayBuffer>) =>
  crypto.subtle.importKey('raw', value, 'AES-GCM', false, ['encrypt', 'decrypt'])
async function passwordKey(password: string, salt: string) {
  const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: unpack(salt), iterations: 600000, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}
async function seal(key: CryptoKey, label: string, data: Uint8Array<ArrayBuffer>): Promise<Cipher> {
  const iv = bytes(12)
  const result = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: enc.encode('4dev-v1:' + label) },
    key,
    data,
  )
  return { iv: pack(iv), ciphertext: pack(new Uint8Array(result)) }
}
async function open(key: CryptoKey, label: string, value: Cipher) {
  try {
    const result = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unpack(value.iv), additionalData: enc.encode('4dev-v1:' + label) },
      key,
      unpack(value.ciphertext),
    )
    return new Uint8Array(result)
  } catch {
    throw Error('Incorrect password or damaged vault. No changes made.')
  }
}
async function wrap(password: string, raw: Uint8Array<ArrayBuffer>) {
  if (typeof password !== 'string' || password.trim().length < 12 || password.length > 256)
    throw Error('Use 12–256 characters for your password.')
  const salt = pack(bytes(16))
  return { salt, wrapped: await seal(await passwordKey(password, salt), 'master', raw) }
}
async function unwrap(box: Box, password: string) {
  if (box?.format !== '4dev-v1' || box.salt?.length !== 24 || !box.revision)
    throw Error('Unsupported vault format.')
  return open(await passwordKey(password, box.salt), 'master', box.wrapped)
}
let session: Open | undefined, plan: Plan | undefined
function current() {
  if (!session) throw Error('Unlock your vault to continue.')
  return session
}
async function requireCurrentRevision() {
  const snapshot = current()
  if ((await (await db).get('vault', 'local'))?.revision !== snapshot.box.revision)
    throw Error('Vault changed in another tab. Lock and reopen it before continuing.')
  return snapshot
}
function snapshot(): Account {
  const { records, history, backedUp } = current().data
  return { wallets: records.map((x) => x.wallet), history, backedUp }
}
async function persist(
  key: CryptoKey,
  envelope: Pick<Box, 'salt' | 'wrapped'>,
  data: Data,
  expected?: string,
) {
  // Keep the revision compare and write inside the same IndexedDB transaction.
  const revision = crypto.randomUUID()
  const box: Box = {
    format: '4dev-v1',
    revision,
    salt: envelope.salt,
    wrapped: envelope.wrapped,
    contents: await seal(key, revision, enc.encode(JSON.stringify(data))),
  }
  const tx = (await db).transaction('vault', 'readwrite', { durability: 'strict' })
  const stored = await tx.store.get('local')
  if (expected === undefined ? stored !== undefined : stored?.revision !== expected) {
    await tx.done
    throw Error('Vault changed in another tab. Lock and reopen it before continuing.')
  }
  await tx.store.put(box, 'local')
  await tx.done
  session = { key, box, data }
  return snapshot()
}
async function save(update: Partial<Data>) {
  const { key, data, box } = current()
  return persist(key, box, { ...data, ...update }, box.revision)
}
async function unlock(box: Box, password: string, restoring: boolean) {
  const raw = await unwrap(box, password)
  const key = await aes(raw)
  raw.fill(0)
  const data = JSON.parse(dec.decode(await open(key, box.revision, box.contents))) as Data
  if (
    !Array.isArray(data.records) ||
    !Array.isArray(data.history) ||
    data.records.length > 2000 ||
    data.history.length > 500
  )
    throw Error('Invalid backup contents.')
  if (restoring) {
    const used = new Set<string>()
    for (const item of data.records) {
      const { family, address, watch, name, group } = item.wallet
      if (
        !['sol', 'evm'].includes(family) ||
        typeof name !== 'string' ||
        typeof group !== 'string' ||
        typeof watch !== 'boolean' ||
        watch === !!item.sealed ||
        used.has(address) ||
        (await normalize(address, family)) !== address
      )
        throw Error('Invalid backup wallet.')
      used.add(address)
      if (!watch) {
        const secret = dec.decode(await open(key, address, item.sealed!))
        const [account] = await makeKeys({
          family,
          input: secret,
          count: 1,
          mode: 'import',
          start: 0,
          name: '',
          group: '',
        })
        if (address !== account.address) throw Error('Backup account mismatch.')
      }
    }
    for (const row of data.history) {
      if (
        !['from', 'to', 'hash', 'chain', 'amount', 'action', 'status'].every(
          (field) => typeof row[field as keyof Entry] === 'string',
        ) ||
        !Number.isFinite(row.time) ||
        (row.token != null && typeof row.token !== 'string')
      )
        throw Error('Invalid backup activity.')
      network(row.chain)
    }
    return persist(key, box, { records: data.records, history: data.history, backedUp: true })
  }
  session = { key, box, data }
  return snapshot()
}
async function secretFor(address: string) {
  const { key, data } = current()
  const row = data.records.find((row) => row.wallet.address === address)
  if (!row?.sealed || row.wallet.watch) throw Error('Signing key unavailable.')
  return dec.decode(await open(key, address, row.sealed))
}
async function postBatch(id: string) {
  const pending = plan
  plan = undefined
  if (!pending || pending.view.id !== id) throw Error('Review the transaction again.')
  const { calls, chain, url, view } = pending
  await requireCurrentRevision()
  await checkNetwork(network(chain), url)
  let count = 0
  for (const call of calls) {
    try {
      if (Date.now() > view.expires) throw Error('Quote expired. Review again.')
      const { from, to, amount, action } = call.row
      const { hash, send } = await call.sign(await secretFor(from))
      if (Date.now() > view.expires) throw Error('Quote expired. Review again.')
      const entry: Entry = {
        hash,
        chain,
        from,
        to,
        amount,
        action,
        token: view.token,
        time: Date.now(),
        status: 'unknown',
      }
      const history = current().data.history
      if (history.some((x) => x.hash === hash)) throw Error('Transaction already recorded. Check activity.')
      // Record the locally computed hash before sending: an RPC timeout does not mean failure.
      await save({ history: [entry, ...history].slice(0, 500) })
      await send()
      count++
      await save({ history: [{ ...entry, status: 'pending' }, ...current().data.history.slice(1)] })
    } catch {
      return {
        account: snapshot(),
        count,
        failure:
          'Batch stopped. Check Activity and the explorer before retrying. A transaction may already be onchain.',
      }
    }
  }
  return { account: snapshot(), count }
}
type Handlers = { [K in keyof RequestMap]: (data: RequestMap[K][0]) => Promise<RequestMap[K][1]> }
const handlers: Handlers = {
  exists: async () => (await (await db).count('vault', 'local')) > 0,
  async create(password) {
    const raw = bytes(32),
      key = await aes(raw),
      envelope = await wrap(password, raw)
    raw.fill(0)
    return persist(key, envelope, { records: [], history: [], backedUp: false })
  },
  async restore({ data, password }) {
    if (data.length > 10_000_000) throw Error('Backup too large.')
    let box: Box
    try {
      box = JSON.parse(data)
    } catch {
      throw Error('Select an encrypted .4dev backup file.')
    }
    return unlock(box, password, true)
  },
  async unlock(password) {
    const box = await (await db).get('vault', 'local')
    if (!box) throw Error('Local vault missing. Restore from your backup.')
    return unlock(box, password, false)
  },
  async password({ old, next }) {
    const { key, data, box } = await requireCurrentRevision()
    ;(await unwrap(box, old)).fill(0)
    const raw = bytes(32),
      newKey = await aes(raw),
      envelope = await wrap(next, raw)
    raw.fill(0)
    // Rotate the master key too. Old backups must not unlock wallets added later.
    const records: RecordData[] = []
    for (const row of data.records) {
      if (!row.sealed) {
        records.push(row)
        continue
      }
      const plain = await open(key, row.wallet.address, row.sealed)
      try {
        records.push({ wallet: row.wallet, sealed: await seal(newKey, row.wallet.address, plain) })
      } finally {
        plain.fill(0)
      }
    }
    plan = undefined
    return persist(newKey, envelope, { ...data, records, backedUp: false }, box.revision)
  },
  async add(input) {
    const { key, data } = current()
    const keys = await makeKeys(input)
    const records = [...data.records],
      used = new Set(records.map((r) => r.wallet.address))
    if (records.length + keys.length > 2000) throw Error('Vault limit: 2,000 wallets.')
    for (const [index, { address, secret }] of keys.entries()) {
      if (used.has(address)) throw Error(`Duplicate wallet at row ${index + 1}. Nothing added.`)
      used.add(address)
      const name = input.name.trim().slice(0, 40)
      const wallet: Wallet = {
        name: name ? (keys.length === 1 ? name : `${name} ${index + 1}`) : `Wallet ${records.length + 1}`,
        address,
        family: input.family,
        group: input.group.trim().slice(0, 30),
        watch: !secret,
        pinned: false,
        created: Date.now(),
      }
      records.push({ wallet, sealed: secret ? await seal(key, address, enc.encode(secret)) : undefined })
    }
    return save({ records, backedUp: false })
  },
  async organize({ addresses, change }) {
    // Commit the whole selection at one vault revision, without opening any secrets.
    const remaining = new Set(addresses)
    if (!remaining.size || remaining.size !== addresses.length) throw Error('Invalid wallet selection.')
    const patch = 'group' in change ? { group: change.group.trim().slice(0, 30) } : { pinned: change.pinned }
    if ('pinned' in patch && typeof patch.pinned !== 'boolean') throw Error('Invalid pin state.')
    const records = current().data.records.map((r) =>
      remaining.delete(r.wallet.address) ? { ...r, wallet: { ...r.wallet, ...patch } } : r,
    )
    if (remaining.size) throw Error('Wallet selection changed. Please select again.')
    return save({ records, backedUp: false })
  },
  async update({ address, name, pinned, group }) {
    if (!name.trim()) throw Error('Wallet name required.')
    const records = current().data.records.map((r) =>
      r.wallet.address !== address
        ? r
        : {
            ...r,
            wallet: { ...r.wallet, name: name.trim().slice(0, 48), pinned, group: group.trim().slice(0, 30) },
          },
    )
    return save({ records, backedUp: false })
  },
  async remove({ address, password }) {
    const { data, box } = current()
    ;(await unwrap(box, password)).fill(0)
    plan = undefined
    return save({ records: data.records.filter((r) => r.wallet.address !== address), backedUp: false })
  },
  async reveal({ address, password }) {
    ;(await unwrap((await requireCurrentRevision()).box, password)).fill(0)
    return secretFor(address)
  },
  async backup() {
    await save({ backedUp: true })
    return JSON.stringify(current().box)
  },
  async prepare(intent) {
    plan = undefined
    await requireCurrentRevision()
    try {
      plan = await prepare(intent, snapshot().wallets)
      return plan.view
    } catch (e) {
      if (e instanceof Error && !('code' in e) && e.message.length < 190) throw e
      throw Error(
        'Could not simulate this route. Check the token, liquidity, allowance and RPC capabilities.',
      )
    }
  },
  async cancel(id) {
    if (plan?.view.id === id) plan = undefined
  },
  broadcast: postBatch,
  async refresh({ network: id, rpc }) {
    const c = network(id)
    await checkNetwork(c, rpc)
    const history = [...current().data.history]
    const pending = history
      .filter((e) => e.chain === id && ['pending', 'unknown'].includes(e.status))
      .slice(0, 25)
    let modified = false
    for (const item of pending) {
      const status = await txStatus(c, rpc, item.hash)
      if (status) {
        history[history.indexOf(item)] = { ...item, status }
        modified = true
      }
    }
    return modified ? save({ history }) : snapshot()
  },
}
let queue = Promise.resolve()
self.onmessage = ({ data: { id, op, data } }) => {
  queue = queue.then(async () => {
    try {
      const value = await handlers[op as keyof RequestMap](data as never)
      self.postMessage({ id, value })
    } catch (err) {
      const message =
        err instanceof Error && err.constructor === Error
          ? err.message
          : 'Operation failed. Check browser storage and network access.'
      self.postMessage({ id, error: message })
    }
  })
}
