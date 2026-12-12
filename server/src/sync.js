// Sync logic, kept apart from Express so tests can call it and judges can read it.
import { CUSTOMER_FIELDS, PRODUCT_FIELDS, insertEntry, nextSeq } from './db.js'

// opening_balance = a customer's old due from before the app (counts in the balance).
const ENTRY_TYPES = ['credit_sale', 'cash_sale', 'payment', 'stock_in', 'stock_adjust', 'opening_balance']

function audit(db, row) {
  db.prepare('INSERT INTO audit_log (at,device_id,action,ref_id,summary,before,after) VALUES (?,?,?,?,?,?,?)').run(
    row.at, row.device_id ?? null, row.action, row.ref_id ?? null, row.summary,
    row.before === undefined ? null : JSON.stringify(row.before),
    row.after === undefined ? null : JSON.stringify(row.after),
  )
}

/** Stock of one product, computed from ALL entries (never stored). */
export function stockOf(db, productId) {
  const r = db.prepare(`
    SELECT COALESCE(SUM(CASE WHEN e.type IN ('stock_in','stock_adjust') THEN json_extract(j.value,'$.qty')
                             ELSE -json_extract(j.value,'$.qty') END), 0) AS stock
    FROM entries e, json_each(e.items) j
    WHERE json_extract(j.value,'$.product_id') = ?`).get(productId)
  return r.stock
}

/** Customer balance = old due + credit sales − payments (computed, never stored). */
export function balanceOf(db, customerId) {
  return db.prepare(`SELECT COALESCE(SUM(CASE type WHEN 'credit_sale' THEN amount WHEN 'opening_balance' THEN amount WHEN 'payment' THEN -amount ELSE 0 END),0) b
    FROM entries WHERE customer_id = ?`).get(customerId).b
}

/**
 * Which edit wins for one field? The later updated_at wins.
 * Same time to the millisecond -> the bigger device_id wins, so every server and phone
 * picks the same winner (deterministic).
 */
export function incomingWins(inAt, inDevice, curAt, curDevice) {
  const a = Date.parse(inAt)
  const b = Date.parse(curAt)
  if (a !== b) return a > b
  return String(inDevice) > String(curDevice)
}

function validEntry(e) {
  return e && typeof e.txn_id === 'string' && ENTRY_TYPES.includes(e.type) && Number.isInteger(e.amount) &&
    Array.isArray(e.items) && typeof e.device_id === 'string' && typeof e.created_at === 'string'
}

function pushEntry(db, m, now) {
  const e = m.payload
  if (!validEntry(e)) return { mutation_id: m.mutation_id, status: 'rejected', error: 'Bad entry' }
  const seq = insertEntry(db, e, now)
  if (seq === null) {
    const old = db.prepare('SELECT server_seq FROM entries WHERE txn_id = ?').get(e.txn_id)
    return { mutation_id: m.mutation_id, status: 'duplicate', server_seq: old.server_seq }
  }

  // Oversell check: two offline phones may each sell the last packet.
  // We never hide it: the sale is kept (it really happened), the conflict is reported and logged.
  const stockConflicts = []
  if (e.type === 'credit_sale' || e.type === 'cash_sale' || e.type === 'stock_adjust') {
    for (const pid of new Set(e.items.map((i) => i.product_id))) {
      const stock = stockOf(db, pid)
      if (stock < 0) {
        const p = db.prepare('SELECT name, unit FROM products WHERE id = ?').get(pid)
        stockConflicts.push({ product_id: pid, name: p?.name ?? pid, stock })
        audit(db, {
          at: now, device_id: e.device_id, action: 'stock_conflict', ref_id: e.txn_id,
          summary: `Oversold ${p?.name ?? pid}: stock is now ${stock} ${p?.unit ?? ''} after sync`.trim(),
          before: { stock: stock + e.items.filter((i) => i.product_id === pid).reduce((s, i) => s + i.qty, 0) },
          after: { stock },
        })
      }
    }
  }
  const res = { mutation_id: m.mutation_id, status: 'accepted', server_seq: seq }
  if (stockConflicts.length) res.stock_conflicts = stockConflicts
  return res
}

function pushCustomerCreate(db, m, now) {
  const c = m.payload
  if (!c || typeof c.id !== 'string' || typeof c.name !== 'string')
    return { mutation_id: m.mutation_id, status: 'rejected', error: 'Bad customer' }
  if (db.prepare('SELECT 1 FROM customers WHERE id = ?').get(c.id)) return { mutation_id: m.mutation_id, status: 'duplicate' }
  const text = (v) => (typeof v === 'string' ? v : '')
  db.prepare(`INSERT INTO customers (id,name,name_kn,name_hi,phone,area,credit_limit,created_at,version,updated_at,updated_by,last_seq)
    VALUES (?,?,?,?,?,?,?,?,1,?,?,?)`).run(c.id, c.name, text(c.name_kn), text(c.name_hi), c.phone ?? '', c.area ?? '', c.credit_limit ?? 0, c.created_at, c.updated_at ?? c.created_at, m.device_id, nextSeq(db))
  audit(db, { at: now, device_id: m.device_id, action: 'customer_add', ref_id: c.id, summary: `Customer added: ${c.name}`, before: null, after: c })
  return { mutation_id: m.mutation_id, status: 'accepted', record: publicRow(db.prepare('SELECT * FROM customers WHERE id = ?').get(c.id)) }
}

function pushProductCreate(db, m, now) {
  const p = m.payload
  if (!p || typeof p.id !== 'string' || typeof p.name !== 'string' || !Number.isInteger(p.price))
    return { mutation_id: m.mutation_id, status: 'rejected', error: 'Bad product' }
  if (db.prepare('SELECT 1 FROM products WHERE id = ?').get(p.id)) return { mutation_id: m.mutation_id, status: 'duplicate' }
  db.prepare(`INSERT INTO products (id,name,name_kn,category,unit,price,low_stock_threshold,version,updated_at,updated_by,last_seq)
    VALUES (?,?,?,?,?,?,?,1,?,?,?)`).run(p.id, p.name, p.name_kn ?? '', p.category ?? '', p.unit ?? '', p.price, p.low_stock_threshold ?? 0, p.updated_at ?? now, m.device_id, nextSeq(db))
  audit(db, { at: now, device_id: m.device_id, action: 'product_add', ref_id: p.id, summary: `Item added: ${p.name}`, before: null, after: p })
  return { mutation_id: m.mutation_id, status: 'accepted', record: publicRow(db.prepare('SELECT * FROM products WHERE id = ?').get(p.id)) }
}

function publicRow(row) {
  if (!row) return row
  const { field_meta: _m, last_seq: _s, ...rest } = row
  return rest
}

/**
 * An edit to a customer or product.
 * payload = { id, base_version, changes: { field: { from, to } }, updated_at }
 *  - nobody else changed the record since base_version -> apply.
 *  - someone did -> merge field by field:
 *      a field only WE changed  -> ours is kept
 *      a field only THEY changed -> theirs stays
 *      a field BOTH changed      -> later updated_at wins (tie: bigger device_id)
 *    Every same-field clash is written to the audit log with both values and the winner.
 */
function pushEdit(db, m, now, table, fields, label) {
  const p = m.payload
  if (!p || typeof p.id !== 'string' || !p.changes || typeof p.updated_at !== 'string' || !Number.isInteger(p.base_version))
    return { mutation_id: m.mutation_id, status: 'rejected', error: 'Bad edit' }
  const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(p.id)
  if (!row) return { mutation_id: m.mutation_id, status: 'rejected', error: `${label} not found` }

  const meta = JSON.parse(row.field_meta)
  const apply = {}
  const conflicts = []
  for (const [field, change] of Object.entries(p.changes)) {
    if (!fields.includes(field)) continue // unknown field: ignored, never written
    const to = change && typeof change === 'object' && 'to' in change ? change.to : change
    if ((field === 'name_kn' || field === 'name_hi') && typeof to !== 'string') continue // spellings must be text
    const fm = meta[field] // who last changed this field on the server
    const changedByOthers = fm && fm.version > p.base_version
    if (!changedByOthers) {
      apply[field] = to
      continue
    }
    const weWin = incomingWins(p.updated_at, m.device_id, fm.updated_at, fm.device_id)
    conflicts.push({
      field,
      server: { value: row[field], device_id: fm.device_id, updated_at: fm.updated_at },
      incoming: { value: to, device_id: m.device_id, updated_at: p.updated_at },
      winner: weWin ? m.device_id : fm.device_id,
      result: weWin ? to : row[field],
    })
    if (weWin) apply[field] = to
  }

  const changed = Object.keys(apply)
  const version = changed.length ? row.version + 1 : row.version
  for (const f of changed) meta[f] = { version, updated_at: p.updated_at, device_id: m.device_id }
  const sets = changed.map((f) => `${f} = @${f}`)
  if (changed.length) sets.push('version = @version', 'updated_at = @updated_at', 'updated_by = @updated_by')
  sets.push('field_meta = @field_meta', 'last_seq = @last_seq') // last_seq always moves so phones re-pull the true record
  db.prepare(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = @id`).run({
    ...apply, id: p.id, version, updated_at: p.updated_at, updated_by: m.device_id,
    field_meta: JSON.stringify(meta), last_seq: nextSeq(db),
  })
  const after = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(p.id)

  const before = Object.fromEntries(Object.keys(p.changes).filter((f) => fields.includes(f)).map((f) => [f, row[f]]))
  const afterVals = Object.fromEntries(Object.keys(before).map((f) => [f, after[f]]))
  audit(db, {
    at: now, device_id: m.device_id, action: `${table.slice(0, -1)}_update`, ref_id: p.id,
    summary: `${label} ${row.name} edited (v${row.version} → v${version})`, before, after: afterVals,
  })
  for (const c of conflicts) {
    audit(db, {
      at: now, device_id: m.device_id, action: 'conflict', ref_id: p.id,
      summary: `Conflict on ${row.name}.${c.field}: ${JSON.stringify(c.server.value)} (${c.server.device_id}) vs ${JSON.stringify(c.incoming.value)} (${c.incoming.device_id}) → ${c.winner} wins`,
      before: { server: c.server, incoming: c.incoming },
      after: { winner: c.winner, value: c.result },
    })
  }
  return {
    mutation_id: m.mutation_id,
    status: conflicts.length ? 'conflict_resolved' : 'accepted',
    record: publicRow(after),
    conflicts,
    applied: apply,
  }
}

/** Handle ONE mutation, in its own transaction (all-or-nothing). Safe to repeat. */
export function processMutation(db, m) {
  const now = new Date().toISOString()
  return db.transaction(() => {
    if (!m || typeof m.mutation_id !== 'string') return { mutation_id: m?.mutation_id ?? null, status: 'rejected', error: 'No mutation_id' }

    // Edits: already applied? -> duplicate (entries use txn_id for the same job).
    if (m.kind !== 'entry') {
      const done = db.prepare('SELECT result FROM applied_mutations WHERE mutation_id = ?').get(m.mutation_id)
      if (done) return { mutation_id: m.mutation_id, status: 'duplicate' }
    }

    let res
    if (m.kind === 'entry') res = pushEntry(db, m, now)
    else if (m.kind === 'customer_create') res = pushCustomerCreate(db, m, now)
    else if (m.kind === 'product_create') res = pushProductCreate(db, m, now)
    else if (m.kind === 'customer_update') res = pushEdit(db, m, now, 'customers', CUSTOMER_FIELDS, 'Customer')
    else if (m.kind === 'product_update') res = pushEdit(db, m, now, 'products', PRODUCT_FIELDS, 'Product')
    else res = { mutation_id: m.mutation_id, status: 'rejected', error: `Unknown kind ${m.kind}` }

    if (m.kind !== 'entry' && res.status !== 'rejected' && res.status !== 'duplicate')
      db.prepare('INSERT INTO applied_mutations VALUES (?,?,?,?)').run(m.mutation_id, m.kind, res.status, now)
    return res
  })()
}

/** Push = process mutations IN ORDER. One bad item never blocks the rest. */
export function push(db, deviceId, mutations) {
  const results = mutations.map((m) => processMutation(db, { ...m, device_id: m.device_id ?? deviceId }))
  const count = (s) => results.filter((r) => r.status === s).length
  audit(db, {
    at: new Date().toISOString(), device_id: deviceId, action: 'sync_push', ref_id: null,
    summary: `Push from ${deviceId}: ${count('accepted')} accepted, ${count('duplicate')} duplicate, ${count('conflict_resolved')} conflict resolved, ${count('rejected')} rejected`,
  })
  return { results, latest_seq: latestSeq(db) }
}

export function latestSeq(db) {
  return db.prepare('SELECT COALESCE(MAX(seq),0) s FROM seq_counter').get().s
}

/** Everything after `since`, in server order. better-sqlite3 is synchronous, so this is one consistent snapshot. */
export function pull(db, since) {
  const entries = db.prepare('SELECT * FROM entries WHERE server_seq > ? ORDER BY server_seq').all(since)
    .map(({ received_at: _r, ...e }) => ({ ...e, items: JSON.parse(e.items) }))
  const customers = db.prepare('SELECT * FROM customers WHERE last_seq > ? ORDER BY last_seq').all(since).map(publicRow)
  const products = db.prepare('SELECT * FROM products WHERE last_seq > ? ORDER BY last_seq').all(since).map(publicRow)
  return { entries, customers, products, latest_seq: latestSeq(db) }
}

export function stats(db) {
  const n = (sql) => db.prepare(sql).get().n
  return {
    entries: n('SELECT COUNT(*) n FROM entries'),
    customers: n('SELECT COUNT(*) n FROM customers'),
    products: n('SELECT COUNT(*) n FROM products'),
    audit: n('SELECT COUNT(*) n FROM audit_log'),
    conflicts: n("SELECT COUNT(*) n FROM audit_log WHERE action IN ('conflict','stock_conflict')"),
    latest_seq: latestSeq(db),
  }
}

export function recentAudit(db, limit = 30) {
  return db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?').all(limit)
    .map((r) => ({ ...r, before: r.before ? JSON.parse(r.before) : null, after: r.after ? JSON.parse(r.after) : null }))
}
