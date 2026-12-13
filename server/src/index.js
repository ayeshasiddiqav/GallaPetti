// Starts the sync server: `npm start` (or `npm run dev` to restart on file changes).
import 'dotenv/config'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { createChotu } from './chotu.js'
import { openDb } from './db.js'
import { createSms, createTwilioSender } from './sms.js'
import { backfillSpellings, createTransliterate } from './transliterate.js'

const here = dirname(fileURLToPath(import.meta.url))
// Database file: DB_FILE (full path), else DB_DIR (folder) + galla.db, else ./data/galla.db. The folder is created if missing.
// On Render, point DB_DIR at a persistent disk, otherwise the data is wiped on every deploy.
const file = process.env.DB_FILE || join(process.env.DB_DIR || join(here, '..', 'data'), 'galla.db')
mkdirSync(dirname(file), { recursive: true })

const db = openDb(file)
const port = Number(process.env.PORT) || 4000
// Gemini key and model only live here on the server (server/.env), never in the app.
const chotu = createChotu({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL })
if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) console.warn('Chotu is off: set GEMINI_API_KEY and GEMINI_MODEL in server/.env')

const transliterate = createTransliterate({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL })

// Twilio keys also only live in server/.env. Missing keys -> reminders answer "sms_not_setup".
const send = createTwilioSender({ sid: process.env.TWILIO_ACCOUNT_SID, token: process.env.TWILIO_AUTH_TOKEN, from: process.env.TWILIO_FROM_NUMBER })
if (!send) console.warn('SMS sending is off: set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER in server/.env')
const sms = createSms({ db, send, template: process.env.TWILIO_TRIAL_TEMPLATE })

// Host 0.0.0.0 = reachable from outside the machine (Render needs this). PORT is set by Render.
createApp({ db, apiKey: process.env.API_KEY, chotu, transliterate, sms }).listen(port, '0.0.0.0', () => {
  console.log(`Galla Petti sync server listening on 0.0.0.0:${port}  (db: ${file})`)
  // Customers saved before names had Kannada/Hindi spellings: fill them once (phones pull the result).
  void backfillSpellings(db, transliterate).then((n) => n && console.log(`Backfill: Kannada/Hindi names written for ${n} customer(s)`))
})
