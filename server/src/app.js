// The Express app. Built by a function so tests can start it on a random port with a temp DB.
import cors from 'cors'
import express from 'express'
import { pull, push, recentAudit, stats } from './sync.js'

export function createApp({ db, apiKey }) {
  if (!apiKey) throw new Error('API_KEY missing: copy server/.env.example to server/.env and set it')
  const app = express()
  app.use(cors({ allowedHeaders: ['Content-Type', 'x-api-key'] }))
  app.use(express.json({ limit: '2mb' }))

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

  app.get('/stats', (_req, res) => res.json(stats(db)))
  app.get('/audit', (req, res) => res.json(recentAudit(db, Math.min(Number(req.query.limit) || 30, 200))))

  app.use((err, _req, res, _next) => {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  })
  return app
}
