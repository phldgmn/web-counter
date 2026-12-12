import { openDb } from './db'
import { createApp } from './app'

const pin = process.env.APP_PIN
const sessionSecret = process.env.SESSION_SECRET
if (!pin || !sessionSecret || sessionSecret.length < 32) {
  console.error('APP_PIN and SESSION_SECRET (>= 32 chars) are required')
  process.exit(1)
}
const port = Number(process.env.PORT ?? 3000)
const db = openDb(process.env.DB_PATH ?? './data/wildlife.db')
const app = createApp(db, { pin, sessionSecret, staticDir: process.env.STATIC_DIR ?? './dist/web' })

export default { port, fetch: app.fetch }
