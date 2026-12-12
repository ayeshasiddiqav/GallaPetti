// Starts the sync server: `npm start` (or `npm run dev` to restart on file changes).
import 'dotenv/config'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { createChotu } from './chotu.js'
import { openDb } from './db.js'
import { createTransliterate } from './transliterate.js'

const here = dirname(fileURLToPath(import.meta.url))
const file = process.env.DB_FILE || join(here, '..', 'data', 'galla.db')
mkdirSync(dirname(file), { recursive: true })

const db = openDb(file)
const port = Number(process.env.PORT) || 4000
// Gemini key and model only live here on the server (server/.env), never in the app.
const chotu = createChotu({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL })
if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) console.warn('Chotu is off: set GEMINI_API_KEY and GEMINI_MODEL in server/.env')

const transliterate = createTransliterate({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL })

createApp({ db, apiKey: process.env.API_KEY, chotu, transliterate }).listen(port, () => {
  console.log(`Galla Petti sync server on http://localhost:${port}  (db: ${file})`)
})
