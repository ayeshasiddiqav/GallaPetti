// The Express app. Built by a function so tests can start it on a random port with a temp DB.
import cors from 'cors'
import express from 'express'
import { resetAll } from './db.js'
import { pull, push, recentAudit, stats } from './sync.js'

// Browsers allowed to call the server directly: the deployed app, and localhost while developing.
// (On Vercel the app calls /api on its own address, so those calls are not cross-origin at all.)
// More origins: ALLOWED_ORIGINS=https://a.example,https://b.example (comma separated).
const APP_ORIGIN = 'https://galla-petti-pi.vercel.app'
export function originAllowed(origin, extra = process.env.ALLOWED_ORIGINS) {
  if (!origin) return true // not a browser (curl, server to server)
  if (origin === APP_ORIGIN) return true
  if ((extra ?? '').split(',').map((s) => s.trim()).filter(Boolean).includes(origin)) return true
  try {
    const h = new URL(origin).hostname
    return h === 'localhost' || h === '127.0.0.1' || h === '[::1]'
  } catch {
    return false
  }
}

export function createApp({ db, apiKey, chotu, transliterate, sms }) {
  if (!apiKey) throw new Error('API_KEY missing: copy server/.env.example to server/.env and set it')
  const app = express()
  app.use(cors({ origin: (origin, cb) => cb(null, originAllowed(origin)), allowedHeaders: ['Content-Type', 'x-api-key'] }))
  app.use(express.json({ limit: '4mb' }))

  // Health check has no key, so the phone can ping it to see if the server is reachable.
  app.get('/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }))

  // Every other route needs the x-api-key header.
  app.use((req, res, next) => {
    if (req.get('x-api-key') !== apiKey) return res.status(401).json({ error: 'Missing or wrong x-api-key' })
    next()
  })

  app.post('/sync/push', (req, res) => {
    const { device_id, mutations } = req.body ?? {}
    if (typeof device_id !== 'string' || !Array.isArray(mutations))
      return res.status(400).json({ error: 'Body must be { device_id, mutations: [] }' })
    res.json(push(db, device_id, mutations))
  })

  app.get('/sync/pull', (req, res) => {
    const since = Number(req.query.since ?? 0)
    if (!Number.isInteger(since) || since < 0) return res.status(400).json({ error: 'since must be a whole number' })
    res.json(pull(db, since))
  })

  // Testing only (Settings > Testing > Reset all data). Still needs the API key.
  app.post('/admin/reset', (_req, res) => {
    resetAll(db)
    res.json({ ok: true })
  })

  // Chotu (AI helper). Only suggests an action; the app saves it after the user confirms.
  app.post('/chotu', async (req, res) => {
    if (!chotu) return res.status(503).json({ error: 'chotu_no_key' })
    const out = await chotu(req.body)
    res.status(out.status).json(out.body)
  })

  // Names in Kannada / Hindi letters (transliteration). Same Gemini setup as Chotu; saves nothing.
  app.post('/transliterate', async (req, res) => {
    if (!transliterate) return res.status(503).json({ error: 'chotu_no_key' })
    const out = await transliterate(req.body)
    res.status(out.status).json(out.body)
  })

  // SMS reminder through Twilio. Idempotent on txn_id (see sms.js).
  app.post('/sms/send', async (req, res) => {
    if (!sms) return res.status(503).json({ status: 'retry', error: 'sms_not_setup' })
    const out = await sms(req.body)
    res.status(out.status).json(out.body)
  })

  app.get('/stats', (_req, res) => res.json(stats(db)))
  app.get('/audit', (req, res) => res.json(recentAudit(db, Math.min(Number(req.query.limit) || 30, 200))))

  app.use((err, _req, res, _next) => {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  })
  return app
}
