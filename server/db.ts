import { Database } from 'bun:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const MIGRATIONS = [
  `CREATE TABLE profiles (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at TEXT NOT NULL);
CREATE TABLE animals (id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL, emoji TEXT NOT NULL, sort_order INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
CREATE TABLE sightings (id TEXT PRIMARY KEY, animal_id INTEGER NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
  seen_at TEXT NOT NULL, lat REAL, lon REAL, accuracy_m REAL, created_at TEXT NOT NULL);
CREATE INDEX sightings_animal_seen ON sightings(animal_id, seen_at);`,
]

export function openDb(path: string): Database {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new Database(path)
  db.run('PRAGMA journal_mode=WAL')
  db.run('PRAGMA foreign_keys=ON')
  db.run('PRAGMA busy_timeout=5000')
  const current = (db.query('PRAGMA user_version').get() as { user_version: number }).user_version
  if (current < MIGRATIONS.length) {
    db.transaction(() => {
      for (const sql of MIGRATIONS.slice(current)) db.run(sql)
      db.run(`PRAGMA user_version=${MIGRATIONS.length}`)
    })()
  }
  return db
}
