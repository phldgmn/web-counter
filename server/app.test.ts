import { expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MIGRATIONS, openDb } from './db'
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

test('geo sightings: located only, newest first, since filter, unknown profile', async () => {
  const { call } = await authed()
  const p = (await (await call('POST', '/api/profiles', { name: 'Phil' })).json()) as { id: number }
  const a = (await animals(call, p.id))[0]
  const mk = async (seenAt: string, loc?: { lat: number; lon: number }) => {
    const id = crypto.randomUUID()
    await call('POST', '/api/sightings', { id, animalId: a.id, seenAt, ...loc })
    return id
  }
  const A = await mk('2024-01-02T10:00:00Z', { lat: 59.3, lon: 18.0 })
  const B = await mk('2024-01-01T10:00:00Z', { lat: 60, lon: 15 })
  await mk('2024-01-02T11:00:00Z')
  const geo = async (q = '') => ((await (await call('GET', `/api/profiles/${p.id}/sightings/geo${q}`)).json()) as { id: string }[]).map((r) => r.id)
  expect(await geo()).toEqual([A, B])
  expect(await geo('?since=2024-01-02T00:00:00Z')).toEqual([A])
  expect((await call('GET', '/api/profiles/999/sightings/geo')).status).toBe(404)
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
  const a = (await (await call('POST', `/api/profiles/${p.id}/animals`, { name: 'Fox, red', icon: 'fuchs' })).json()) as any
  await call('POST', '/api/sightings', { id: crypto.randomUUID(), animalId: a.id, seenAt: '2024-01-02T10:00:00Z' })
  const res = await call('GET', `/api/profiles/${p.id}/sightings.csv`)
  const text = await res.text()
  expect(res.headers.get('content-type')).toContain('text/csv')
  expect(text.startsWith('seen_at,animal,lat,lon,accuracy_m\n')).toBe(true)
  expect(text).toContain('"Fox, red"')
})

test('migration turns old English defaults into German icons and keeps history', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'wt-')), 'old.db')
  const old = new Database(path)
  old.run(MIGRATIONS[0] as string)
  old.run("INSERT INTO profiles VALUES (1, 'Phil', 'x')")
  old.run("INSERT INTO animals VALUES (1, 1, 'Deer', '🦌', 0, 0), (2, 1, 'Moose', '🫎', 1, 0), (3, 1, 'Custom', '🐟', 2, 0)")
  old.run("INSERT INTO sightings VALUES ('s1', 1, '2024-01-01T00:00:00.000Z', NULL, NULL, NULL, 'x')")
  old.run('PRAGMA user_version=1')
  old.close()

  const db = openDb(path)
  const rows = db.query('SELECT id, name, icon FROM animals WHERE profile_id = 1 ORDER BY sort_order').all() as any[]
  expect(rows[0]).toEqual({ id: 2, name: 'Elch', icon: 'elch' })
  expect(rows.find((r) => r.id === 1)).toEqual({ id: 1, name: 'Reh', icon: 'reh' })
  expect(rows.at(-1)).toEqual({ id: 3, name: 'Custom', icon: '🐟' }) // custom animals sort after defaults
  expect(new Set(rows.map((r) => r.name)).size).toBe(rows.length)
  expect((db.query("SELECT animal_id FROM sightings WHERE id = 's1'").get() as any).animal_id).toBe(1)
})
