import { ApiError, deleteSighting, postSighting, type SightingInput } from './api'

type Op = { kind: 'add'; s: SightingInput } | { kind: 'del'; id: string; animalId: number }

const KEY = 'wt:outbox'
export const outbox = $state<Op[]>(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
const save = () => localStorage.setItem(KEY, JSON.stringify(outbox))

export function enqueue(op: Op) {
  if (op.kind === 'del') {
    const i = outbox.findIndex((o) => o.kind === 'add' && o.s.id === op.id)
    if (i >= 0) {
      outbox.splice(i, 1)
      save()
      return
    }
  }
  outbox.push(op)
  save()
  void flush()
}

export function pendingDelta(animalId: number) {
  let n = 0
  for (const o of outbox) {
    if (o.kind === 'add' && o.s.animalId === animalId) n++
    else if (o.kind === 'del' && o.animalId === animalId) n--
  }
  return n
}

let flushing = false
export async function flush() {
  if (flushing) return
  flushing = true
  let sent = 0
  try {
    while (outbox.length) {
      const op = outbox[0]
      try {
        if (op.kind === 'add') await postSighting(op.s)
        else await deleteSighting(op.id)
        sent++
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) break
        if (e instanceof ApiError && e.status < 500 && e.status !== 429) console.warn('dropping op', op, e)
        else break
      }
      outbox.shift()
      save()
    }
  } finally {
    flushing = false
  }
  if (sent) window.dispatchEvent(new Event('wt:synced'))
}

setInterval(flush, 15000)
window.addEventListener('online', flush)
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && flush())
