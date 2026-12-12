import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveApiUrl } from '../src/lib/apiUrl.ts'

test('app opened on this computer: localhost stays', () => {
  assert.equal(resolveApiUrl('http://localhost:4000', 'localhost'), 'http://localhost:4000')
  assert.equal(resolveApiUrl('http://localhost:4000', '127.0.0.1'), 'http://localhost:4000')
})
test('app opened from a phone on the same Wi-Fi: use that computer, same port', () => {
  assert.equal(resolveApiUrl('http://localhost:4000', '192.168.1.5'), 'http://192.168.1.5:4000')
  assert.equal(resolveApiUrl('http://127.0.0.1:4000/', '192.168.1.5'), 'http://192.168.1.5:4000')
})
test('relative /api (through the Vite proxy) is kept as it is', () => {
  assert.equal(resolveApiUrl('/api', 'abc.trycloudflare.com'), '/api')
  assert.equal(resolveApiUrl('/api', 'localhost'), '/api')
})
test('a real server address is never changed', () => {
  assert.equal(resolveApiUrl('https://galla-api.example.com', '192.168.1.5'), 'https://galla-api.example.com')
  assert.equal(resolveApiUrl('not a url', 'x'), 'not a url')
  assert.equal(resolveApiUrl('http://localhost:4000', undefined), 'http://localhost:4000')
})
