import type { Database } from 'bun:sqlite'
import { createHash, timingSafeEqual } from 'node:crypto'
import { Hono } from 'hono'
import type { Context } from 'hono'
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie'
import { resolve, sep } from 'node:path'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { ICONS } from '../shared/icons'

type Cfg = { pin: string; sessionSecret: string; staticDir: string }

const COOKIE = 'wt_session'

const sha = (s: string) => createHash('sha256').update(s).digest()
const err = (c: Context, status: 400 | 401 | 404 | 409 | 429, code: string) => c.json({ error: code }, status)
const v = ((target: any, schema: any) =>
  zValidator(target, schema, (r, c) => (r.success ? undefined : err(c, 400, 'invalid_request')))) as typeof zValidator

const isoDate = z.string().refine((s) => !Number.isNaN(new Date(s).getTime()))
const name = z.string().trim().min(1).max(40)
const icon = z.string().trim().min(1).max(32)

type AnimalRow = { id: number; name: string; icon: string; sortOrder: number; archived: number; today: number; total: number }
const toAnimal = (r: AnimalRow) => ({ ...r, archived: !!r.archived })

const csvField = (s: string | number | null) => {
  const t = s == null ? '' : String(s)
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

export function createApp(db: Database, cfg: Cfg): Hono {
  const app = new Hono()
  let failures = 0
  let lockedUntil = 0

  app.get('/healthz', (c) => c.text('ok'))

  app.post('/api/login', v('json', z.object({ pin: z.string() })), async (c) => {
    if (Date.now() < lockedUntil) return err(c, 429, 'locked')
    const { pin } = c.req.valid('json')
    if (!timingSafeEqual(sha(pin), sha(cfg.pin))) {
      if (++failures >= 5) {
        lockedUntil = Date.now() + 60_000
        failures = 0
      }
      return err(c, 401, 'invalid_pin')
    }
    failures = 0
    await setSignedCookie(c, COOKIE, 'ok', cfg.sessionSecret, {
      httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'Lax', path: '/', maxAge: 400 * 24 * 3600,
    })
    return c.body(null, 204)
  })

  app.use('/api/*', async (c, next) => {
    if (c.req.path === '/api/login') return next()
    if ((await getSignedCookie(c, cfg.sessionSecret, COOKIE)) !== 'ok') return err(c, 401, 'unauthorized')
    return next()
  })

  app.post('/api/logout', (c) => {
    deleteCookie(c, COOKIE, { path: '/' })
    return c.body(null, 204)
  })

  const int = (s: string) => (/^\d+$/.test(s) ? Number(s) : -1)
  const profileExists = (id: number) => !!db.query('SELECT 1 FROM profiles WHERE id=?').get(id)
  const animalQ = (where: string) => `SELECT a.id, a.name, a.icon, a.sort_order AS sortOrder, a.archived,
      COALESCE(SUM(s.seen_at >= $since), 0) AS today, COUNT(s.id) AS total
    FROM animals a LEFT JOIN sightings s ON s.animal_id = a.id WHERE ${where} GROUP BY a.id ORDER BY a.sort_order`
  const getAnimal = (id: number) => {
    const r = db.query(animalQ('a.id = $id')).get({ $since: '', $id: id }) as AnimalRow | null
    return r && toAnimal(r)
  }

  app.get('/api/profiles', (c) => c.json(db.query('SELECT id, name FROM profiles ORDER BY name').all()))

  app.post('/api/profiles', v('json', z.object({ name })), (c) => {
    const { name } = c.req.valid('json')
    try {
      const id = db.transaction(() => {
        const now = new Date().toISOString()
        const pid = Number(db.query('INSERT INTO profiles (name, created_at) VALUES (?, ?)').run(name, now).lastInsertRowid)
        const ins = db.query('INSERT INTO animals (profile_id, name, icon, sort_order) VALUES (?, ?, ?, ?)')
        Object.entries(ICONS).forEach(([slug, n], i) => ins.run(pid, n, slug, i))
        return pid
      })()
      return c.json({ id, name }, 201)
    } catch (e) {
      if (String(e).includes('UNIQUE')) return err(c, 409, 'name_taken')
      throw e
    }
  })

  app.get('/api/profiles/:pid/animals', v('query', z.object({ since: isoDate })), (c) => {
    const pid = int(c.req.param('pid'))
    if (!profileExists(pid)) return err(c, 404, 'not_found')
    const since = new Date(c.req.valid('query').since).toISOString()
    const rows = db.query(animalQ('a.profile_id = $pid')).all({ $since: since, $pid: pid }) as AnimalRow[]
    return c.json(rows.map(toAnimal))
  })

  app.post('/api/profiles/:pid/animals', v('json', z.object({ name, icon })), (c) => {
    const pid = int(c.req.param('pid'))
    if (!profileExists(pid)) return err(c, 404, 'not_found')
    const { name, icon } = c.req.valid('json')
    const max = db.query('SELECT COALESCE(MAX(sort_order), -1) AS m FROM animals WHERE profile_id=?').get(pid) as { m: number }
    const id = Number(
      db.query('INSERT INTO animals (profile_id, name, icon, sort_order) VALUES (?, ?, ?, ?)').run(pid, name, icon, max.m + 1).lastInsertRowid,
    )
    return c.json(getAnimal(id), 201)
  })

  app.put('/api/profiles/:pid/animals/order', v('json', z.object({ ids: z.array(z.number().int()) })), (c) => {
    const pid = int(c.req.param('pid'))
    if (!profileExists(pid)) return err(c, 404, 'not_found')
    const { ids } = c.req.valid('json')
    const have = (db.query('SELECT id FROM animals WHERE profile_id=?').all(pid) as { id: number }[]).map((r) => r.id)
    if (ids.length !== have.length || new Set(ids).size !== ids.length || !ids.every((i) => have.includes(i)))
      return err(c, 400, 'bad_order')
    const upd = db.query('UPDATE animals SET sort_order=? WHERE id=?')
    db.transaction(() => ids.forEach((id, i) => upd.run(i, id)))()
    return c.body(null, 204)
  })

  app.patch(
    '/api/animals/:id',
    v('json', z.object({ name: name.optional(), icon: icon.optional(), archived: z.boolean().optional() })),
    (c) => {
      const id = int(c.req.param('id'))
      if (!getAnimal(id)) return err(c, 404, 'not_found')
      const b = c.req.valid('json')
      db.query('UPDATE animals SET name=COALESCE(?, name), icon=COALESCE(?, icon), archived=COALESCE(?, archived) WHERE id=?').run(
        b.name ?? null, b.icon ?? null, b.archived === undefined ? null : +b.archived, id,
      )
      return c.json(getAnimal(id))
    },
  )

  app.post(
    '/api/sightings',
    v('json', z.object({
      id: z.string().uuid(), animalId: z.number().int(), seenAt: isoDate,
      lat: z.number().min(-90).max(90).nullish(), lon: z.number().min(-180).max(180).nullish(), accuracy: z.number().nonnegative().nullish(),
    })),
    (c) => {
      const b = c.req.valid('json')
      if (!getAnimal(b.animalId)) return err(c, 404, 'unknown_animal')
      db.query('INSERT OR IGNORE INTO sightings (id, animal_id, seen_at, lat, lon, accuracy_m, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        b.id, b.animalId, new Date(b.seenAt).toISOString(), b.lat ?? null, b.lon ?? null, b.accuracy ?? null, new Date().toISOString(),
      )
      return c.body(null, 201)
    },
  )

  app.delete('/api/sightings/:id', (c) => {
    db.query('DELETE FROM sightings WHERE id=?').run(c.req.param('id'))
    return c.body(null, 204)
  })

  const SIGHTINGS = `SELECT s.id, s.animal_id AS animalId, a.name AS animalName, a.icon, s.seen_at AS seenAt, s.lat, s.lon, s.accuracy_m AS accuracy
    FROM sightings s JOIN animals a ON a.id = s.animal_id WHERE a.profile_id = $pid`

  app.get(
    '/api/profiles/:pid/sightings',
    v('query', z.object({ limit: z.coerce.number().int().min(1).max(500).default(100), before: isoDate.optional() })),
    (c) => {
      const pid = int(c.req.param('pid'))
      if (!profileExists(pid)) return err(c, 404, 'not_found')
      const { limit, before } = c.req.valid('query')
      const rows = db
        .query(`${SIGHTINGS} AND ($before IS NULL OR s.seen_at < $before) ORDER BY s.seen_at DESC LIMIT $limit`)
        .all({ $pid: pid, $before: before ? new Date(before).toISOString() : null, $limit: limit })
      return c.json(rows)
    },
  )

  // shortcut: hard cap of 5000 markers, no clustering; add leaflet.markercluster past a few thousand
  app.get('/api/profiles/:pid/sightings/geo', v('query', z.object({ since: isoDate.optional() })), (c) => {
    const pid = int(c.req.param('pid'))
    if (!profileExists(pid)) return err(c, 404, 'not_found')
    const { since } = c.req.valid('query')
    const rows = db
      .query(`${SIGHTINGS} AND s.lat IS NOT NULL AND s.lon IS NOT NULL AND ($since IS NULL OR s.seen_at >= $since) ORDER BY s.seen_at DESC LIMIT 5000`)
      .all({ $pid: pid, $since: since ? new Date(since).toISOString() : null })
    return c.json(rows)
  })

  app.get('/api/profiles/:pid/sightings.csv', (c) => {
    const pid = int(c.req.param('pid'))
    const p = db.query('SELECT name FROM profiles WHERE id=?').get(pid) as { name: string } | null
    if (!p) return err(c, 404, 'not_found')
    const rows = db.query(`${SIGHTINGS} ORDER BY s.seen_at DESC`).all({ $pid: pid }) as any[]
    const lines = ['seen_at,animal,lat,lon,accuracy_m', ...rows.map((r) => [r.seenAt, r.animalName, r.lat, r.lon, r.accuracy].map(csvField).join(','))]
    const fname = p.name.replace(/[^\w.-]+/g, '_')
    return c.body(lines.join('\n') + '\n', 200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="sightings-${fname}.csv"`,
    })
  })

  const root = resolve(cfg.staticDir)
  app.get('*', async (c) => {
    if (c.req.path.startsWith('/api/')) return err(c, 404, 'not_found')
    const file = resolve(root, '.' + decodeURIComponent(c.req.path))
    if (file.startsWith(root + sep)) {
      const f = Bun.file(file)
      if (await f.exists()) return new Response(f)
    }
    const index = Bun.file(resolve(root, 'index.html'))
    return (await index.exists()) ? new Response(index) : err(c, 404, 'not_found')
  })

  return app
}
