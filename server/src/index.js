// Starts the sync server: `npm start` (or `npm run dev` to restart on file changes).
import 'dotenv/config'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { openDb } from './db.js'

const here = dirname(fileURLToPath(import.meta.url))
const file = process.env.DB_FILE || join(here, '..', 'data', 'galla.db')
mkdirSync(dirname(file), { recursive: true })

const db = openDb(file)
const port = Number(process.env.PORT) || 4000
createApp({ db, apiKey: process.env.API_KEY }).listen(port, () => {
  console.log(`Galla Petti sync server on http://localhost:${port}  (db: ${file})`)
})
