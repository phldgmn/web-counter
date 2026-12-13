import { expect, test } from 'bun:test'
import { openDb } from './db'
import { createApp } from './app'

const SECRET = 'x'.repeat(32)
const mk = () => createApp(openDb(':memory:'), { pin: '1234', sessionSecret: SECRET, staticDir: './nonexistent' })

async function authed() {
  const app = mk()
  const res = await app.request('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '1234' }) })
  expect(res.status).toBe(204)
  const cookie = res.headers.get('set-cookie')!.split(';')[0]
  const call = (method: string, path: string, body?: unknown) =>
    app.request(path, { method, headers: { cookie, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  return { call }
}
type Call = Awaited<ReturnType<typeof authed>>['call']
const SINCE = '2024-01-02T00:00:00.000Z'
const animals = async (call: Call, pid: number) => (await call('GET', `/api/profiles/${pid}/animals?since=${SINCE}`)).json() as Promise<any[]>

test('login wrong pin, lockout after 5 failures', async () => {
  const app = mk()
  const login = (pin: string) => app.request('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin }) })
  for (let i = 0; i < 5; i++) expect((await login('0000')).status).toBe(401)
  expect((await login('1234')).status).toBe(429)
})

test('protected route needs cookie', async () => {
  expect((await mk().request('/api/profiles')).status).toBe(401)
  expect((await mk().request('/healthz')).status).toBe(200)
})

test('profiles seed animals, duplicate name rejected', async () => {
  const { call } = await authed()
  const p = (await (await call('POST', '/api/profiles', { name: 'Phil' })).json()) as any
  const seeded = await animals(call, p.id)
  expect(seeded.length).toBeGreaterThan(20)
  expect(seeded[0].name).toBe('Elch')
  expect((await call('POST', '/api/profiles', { name: 'phil' })).status).toBe(409)
})

test('sightings idempotent, today filter, delete, history', async () => {
  const { call } = await authed()
  const p = (await (await call('POST', '/api/profiles', { name: 'Phil' })).json()) as any
  const a = (await animals(call, p.id))[0]
  const id = crypto.randomUUID()
  const s = { id, animalId: a.id, seenAt: '2024-01-02T10:00:00Z' }
  expect((await call('POST', '/api/sightings', s)).status).toBe(201)
  expect((await call('POST', '/api/sightings', s)).status).toBe(201)
  await call('POST', '/api/sightings', { id: crypto.randomUUID(), animalId: a.id, seenAt: '2024-01-01T10:00:00Z' })
  let cur = (await animals(call, p.id))[0]
  expect([cur.total, cur.today]).toEqual([2, 1])
  expect((await call('POST', '/api/sightings', { ...s, id: crypto.randomUUID(), animalId: 99999 })).status).toBe(404)
  expect((await (await call('GET', `/api/profiles/${p.id}/sightings`)).json() as any[]).length).toBe(2)
  expect((await call('DELETE', `/api/sightings/${id}`)).status).toBe(204)
  cur = (await animals(call, p.id))[0]
  expect([cur.total, cur.today]).toEqual([1, 0])
})

test('reorder validates ids', async () => {
  const { call } = await authed()
  const p = (await (await call('POST', '/api/profiles', { name: 'A' })).json()) as any
  const q = (await (await call('POST', '/api/profiles', { name: 'B' })).json()) as any
  const ids = (await animals(call, p.id)).map((x) => x.id)
  const foreign = (await animals(call, q.id))[0].id
  expect((await call('PUT', `/api/profiles/${p.id}/animals/order`, { ids: [...ids.slice(1), foreign] })).status).toBe(400)
  expect((await call('PUT', `/api/profiles/${p.id}/animals/order`, { ids: [...ids].reverse() })).status).toBe(204)
  expect((await animals(call, p.id))[0].id).toBe(ids.at(-1))
})

test('csv quotes commas', async () => {
  const { call } = await authed()
  const p = (await (await call('POST', '/api/profiles', { name: 'Phil' })).json()) as any
  const a = (await (await call('POST', `/api/profiles/${p.id}/animals`, { name: 'Fox, red', emoji: '🦊' })).json()) as any
  await call('POST', '/api/sightings', { id: crypto.randomUUID(), animalId: a.id, seenAt: '2024-01-02T10:00:00Z' })
  const res = await call('GET', `/api/profiles/${p.id}/sightings.csv`)
  const text = await res.text()
  expect(res.headers.get('content-type')).toContain('text/csv')
  expect(text.startsWith('seen_at,animal,lat,lon,accuracy_m\n')).toBe(true)
  expect(text).toContain('"Fox, red"')
})
