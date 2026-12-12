// Customer search. PURE (tested in tests/search.test.ts).
// Works for names typed in any script (English, ಕನ್ನಡ, हिंदी): we only compare
// normalised text, so "ರವಿ" finds "ರವಿ ಕುಮಾರ್". It looks in the original name AND the Kannada
// and Hindi spellings, so "Ramesh", "ರಮೇಶ್" and "रमेश" all find the same customer.
// Digits search the phone number.
import { allSpellings } from './names.ts'

export function normalize(s: string): string {
  return s.normalize('NFC').toLocaleLowerCase().replace(/\s+/g, ' ').trim()
}

export function matchesCustomer(c: { name: string; name_kn?: string; name_hi?: string; phone: string }, query: string): boolean {
  const q = normalize(query)
  if (!q) return true
  if (allSpellings(c).some((n) => normalize(n).includes(q))) return true
  const digits = q.replace(/\D/g, '')
  return digits.length >= 2 && digits.length === q.replace(/\s/g, '').length && c.phone.includes(digits)
}
