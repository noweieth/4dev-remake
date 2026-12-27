import type { RequestMap } from './model'

let worker: Worker | undefined
export function cancelReview(id: string) {
  if (worker) void request('cancel', id).catch(() => {})
}
let next = 0
const waiting = new Map<number, { resolve: (value: never) => void; reject: (error: Error) => void }>()
export function closeVault() {
  worker?.terminate()
  worker = undefined
  waiting.forEach(({ reject }) => reject(new Error('Vault locked.')))
  waiting.clear()
}
export function request<K extends keyof RequestMap>(
  op: K,
  data: RequestMap[K][0],
): Promise<RequestMap[K][1]> {
  if (!worker) {
    worker = new Worker(new URL('./vault.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data: { id, value, error } }) => {
      const action = waiting.get(id)
      waiting.delete(id)
      if (error) action?.reject(new Error(error))
      else action?.resolve(value as never)
    }
    worker.onerror = () => {
      closeVault()
      window.dispatchEvent(new Event('vaultfault'))
    }
  }
  return new Promise((resolve, reject) => {
    const id = ++next
    waiting.set(id, {
      resolve(value) {
        if (op === 'password' || op === 'remove') window.dispatchEvent(new Event('vaultaccesschanged'))
        resolve(value)
      },
      reject,
    })
    worker!.postMessage({ id, op, data })
  })
}
