import { Database } from 'bun:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { ICONS } from '../shared/icons'

type Migration = string | ((db: Database) => void)

export const MIGRATIONS: Migration[] = [
  `CREATE TABLE profiles (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at TEXT NOT NULL);
CREATE TABLE animals (id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL, emoji TEXT NOT NULL, sort_order INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
CREATE TABLE sightings (id TEXT PRIMARY KEY, animal_id INTEGER NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
  seen_at TEXT NOT NULL, lat REAL, lon REAL, accuracy_m REAL, created_at TEXT NOT NULL);
CREATE INDEX sightings_animal_seen ON sightings(animal_id, seen_at);`,
  germanDefaults,
]

const OLD_DEFAULTS: Record<string, string> = {
  Deer: 'reh', Moose: 'elch', Heron: 'graureiher', Fox: 'fuchs', 'Wild boar': 'wildschwein', 'Bird of prey': 'greifvogel', Hare: 'hase',
}

// emoji -> icon slug; English default animals become German (history kept), missing defaults are added, defaults sorted first.
function germanDefaults(db: Database) {
  db.run('ALTER TABLE animals RENAME COLUMN emoji TO icon')
  type Row = { id: number; name: string; icon: string; sort_order: number }
  for (const { id: pid } of db.query('SELECT id FROM profiles').all() as { id: number }[]) {
    const rows = db.query('SELECT id, name, icon, sort_order FROM animals WHERE profile_id = ? ORDER BY sort_order').all(pid) as Row[]
    const taken = new Set(rows.map((r) => r.name))
    for (const r of rows) {
      const slug = OLD_DEFAULTS[r.name]
      if (!slug || taken.has(ICONS[slug])) continue
      db.query('UPDATE animals SET name = ?, icon = ? WHERE id = ?').run(ICONS[slug], slug, r.id)
      r.name = ICONS[slug]
      r.icon = slug
    }
    for (const [slug, name] of Object.entries(ICONS)) {
      if (rows.some((r) => r.name === name)) continue
      const id = Number(db.query('INSERT INTO animals (profile_id, name, icon, sort_order) VALUES (?, ?, ?, 0)').run(pid, name, slug).lastInsertRowid)
      rows.push({ id, name, icon: slug, sort_order: 1e9 })
    }
    const rank = (r: Row) => (ICONS[r.icon] === r.name ? Object.keys(ICONS).indexOf(r.icon) : 1e6 + r.sort_order)
    rows.sort((a, b) => rank(a) - rank(b))
    rows.forEach((r, i) => db.query('UPDATE animals SET sort_order = ? WHERE id = ?').run(i, r.id))
  }
}

export function openDb(path: string): Database {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new Database(path)
  db.run('PRAGMA journal_mode=WAL')
  db.run('PRAGMA foreign_keys=ON')
  db.run('PRAGMA busy_timeout=5000')
  const current = (db.query('PRAGMA user_version').get() as { user_version: number }).user_version
  if (current < MIGRATIONS.length) {
    db.transaction(() => {
      for (const m of MIGRATIONS.slice(current)) typeof m === 'string' ? db.run(m) : m(db)
      db.run(`PRAGMA user_version=${MIGRATIONS.length}`)
    })()
  }
  return db
}
