// Every language must have exactly the same keys, and the same {{placeholders}}.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const load = (l: string) => JSON.parse(readFileSync(new URL(`../src/i18n/${l}.json`, import.meta.url), 'utf8'))
function flat(o: Record<string, unknown>, p = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(o)) {
    if (v && typeof v === 'object') Object.assign(out, flat(v as Record<string, unknown>, `${p}${k}.`))
    else out[`${p}${k}`] = String(v)
  }
  return out
}
const vars = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort()
const en = flat(load('en'))

for (const lng of ['kn', 'hi']) {
  test(`${lng}.json has the same keys and placeholders as en.json`, () => {
    const other = flat(load(lng))
    assert.deepEqual(Object.keys(other).sort(), Object.keys(en).sort())
    for (const k of Object.keys(en)) assert.deepEqual(vars(other[k]!), vars(en[k]!), `placeholders differ in ${k}`)
    for (const [k, v] of Object.entries(other)) assert.ok(v.trim().length > 0, `empty text in ${k}`)
  })
}
