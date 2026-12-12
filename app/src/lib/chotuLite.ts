// Chotu Lite: understands simple typed commands with NO internet and NO AI.
// PURE (tested in tests/chotuLite.test.ts). Plain word rules, so it is predictable:
//   balance: "<name> baaki / kitna / balance / ಬಾಕಿ / बाकी"
//   udhaar:  "<name> <amount> udhaar / credit / ಉದ್ರಿ / उधार"
//   payment: "<name> <amount> payment / diya / jama / ಜಮಾ / जमा"
// It only finds WHO and HOW MUCH. Saving still needs the shopkeeper to tap Confirm.
import type { ChotuAction } from './chotu.ts'

export type LiteIntent =
  | { type: 'balance' }
  | { type: 'udhaar'; amount: number }
  | { type: 'payment'; amount: number; mode: 'cash' | 'upi' }

export type LiteResult =
  | { kind: 'unclear' } // show example commands
  | { kind: 'ok'; intent: LiteIntent; customerIds: string[]; name: string } // 0, 1 or many matches

// ---------- words ----------
// English/Hinglish words must match exactly (so the name "Payal" is not "pay").
// Kannada/Hindi words of 3+ letters may have an ending stuck on ("ಉದ್ರಿಯಾಗಿ", "उधारी").
const UDHAAR = ['udhaar', 'udhar', 'udhari', 'udhaari', 'udaar', 'udari', 'credit', 'ಉದ್ರಿ', 'उधार']
const PAYMENT = [
  'payment', 'paid', 'pay', 'jama', 'diya', 'diye', 'di', 'mila', 'mile', 'mili', 'received', 'got',
  'ಜಮಾ', 'ಬಂತು', 'ಕೊಟ್ಟ', 'ಪಾವತಿ', 'जमा', 'दिया', 'दिए', 'दिये', 'दी', 'मिला', 'मिले', 'मिली', 'भुगतान',
]
const BALANCE = [
  'baaki', 'baki', 'baqi', 'kitna', 'kitne', 'kitni', 'balance', 'due', 'owe', 'owes',
  'ಬಾಕಿ', 'ಎಷ್ಟು', 'बाकी', 'बकाया', 'कितना', 'कितने', 'कितनी',
]
const UPI = ['upi', 'gpay', 'phonepe', 'paytm', 'online', 'ಯುಪಿಐ', 'यूपीआई']
// Small words that are never a customer name (exact match only).
const FILLER = new Set([
  // English
  'how', 'much', 'does', 'do', 'is', 'what', 'the', 'of', 'from', 'for', 'to', 'by', 'add', 'write', 'give', 'gave',
  'has', 'have', 'rs', 'rupees', 'rupee', 'please', 'amount', 'in', 'a', 'cash', 'now', 'today',
  // Hinglish
  'ka', 'ki', 'ke', 'ko', 'ne', 'se', 'hai', 'he', 'likho', 'likh', 'de', 'do', 'rupaye', 'rupay', 'rupye', 'mein', 'me', 'aur',
  // Hindi
  'का', 'की', 'के', 'को', 'ने', 'से', 'है', 'लिखो', 'लिख', 'दो', 'दे', 'रुपये', 'रुपए', 'रूपये', 'रूपए', 'में', 'मे', 'और', 'नकद',
  // Kannada
  'ರೂಪಾಯಿ', 'ರೂ', 'ಬರೆ', 'ಬರೆಯಿರಿ', 'ಬರಿ', 'ಕೊಡಬೇಕು', 'ಕೊಡು', 'ಇದೆ', 'ಹಣ', 'ಅವರಿಂದ', 'ಅವರಿಗೆ', 'ಹಾಕಿ', 'ಮಾಡಿ', 'ನಗದು',
])

const hasWord = (tokens: string[], list: string[]) => tokens.some((t) => isWord(t, list))
const isWord = (t: string, list: string[]) => list.some((w) => t === w || (/^[^a-z]/.test(w) && [...w].length >= 3 && t.startsWith(w)))

// ---------- text clean-up ----------
/** Hindi (०-९) and Kannada (೦-೯) digits -> 0-9. */
export function toAsciiDigits(s: string): string {
  return s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)).replace(/[೦-೯]/g, (d) => String(d.charCodeAt(0) - 0xce6))
}

/** Lower case, one script for digits, no invisible joiners, words split from numbers. */
function clean(s: string): string {
  return toAsciiDigits(s.normalize('NFC'))
    .toLocaleLowerCase()
    .replace(/[‌‍]/g, '') // zero-width joiners inside Kannada/Hindi words
    .replace(/(\d),(?=\d)/g, '$1') // 1,000 -> 1000
    .replace(/₹/g, ' ')
    .replace(/(\d)([^\d\s.])/g, '$1 $2') // 200rs -> 200 rs
    .replace(/([^\d\s.])(\d)/g, '$1 $2')
    .replace(/[?!,.।:;"“”'‘’()/-]+(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// ---------- names in any script ----------
// Kannada letters sit at the same places as Hindi (Devanagari) letters, 0x380 apart,
// so one table turns both scripts into rough English letters.
const CONSONANTS: Record<number, string> = {
  0x15: 'k', 0x16: 'k', 0x17: 'g', 0x18: 'g', 0x19: 'n', 0x1a: 'c', 0x1b: 'c', 0x1c: 'j', 0x1d: 'j', 0x1e: 'n',
  0x1f: 't', 0x20: 't', 0x21: 'd', 0x22: 'd', 0x23: 'n', 0x24: 't', 0x25: 't', 0x26: 'd', 0x27: 'd', 0x28: 'n', 0x29: 'n',
  0x2a: 'p', 0x2b: 'p', 0x2c: 'b', 0x2d: 'b', 0x2e: 'm', 0x2f: 'y', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'l', 0x34: 'l',
  0x35: 'v', 0x36: 's', 0x37: 's', 0x38: 's', 0x39: 'h', 0x02: 'n', 0x0b: 'r', 0x43: 'r',
}

/**
 * A rough "sound key" so "Ramesh", "रमेश" and "ರಮೇಶ್" all become "rms".
 * Vowels are dropped (they are spelled in too many ways), similar sounds are merged.
 */
export function soundKey(word: string): string {
  let latin = ''
  for (const ch of word) {
    const code = ch.codePointAt(0) ?? 0
    const kn = code >= 0x0c80 && code <= 0x0cff
    const hi = code >= 0x0900 && code <= 0x097f
    if (kn || hi) latin += CONSONANTS[(kn ? code - 0x380 : code) - 0x900] ?? ''
    else if (/[a-z]/.test(ch)) latin += ch
  }
  return latin
    .replace(/chh|ch/g, 'C')
    .replace(/c/g, 'k')
    .replace(/C/g, 'c')
    .replace(/([kgjtdpbs])h/g, '$1') // kh->k, sh->s, th->t ...
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/q/g, 'k')
    .replace(/f/g, 'p')
    .replace(/x/g, 'ks')
    .replace(/[aeiou]/g, '')
    .replace(/(.)\1+/g, '$1') // "kk" -> "k"
}

type Person = { id: string; name: string }

/** How many words of the customer's name this word list hits. tier 2 = same spelling, tier 1 = sounds alike. */
function scoreName(person: Person, words: string[], tier: 1 | 2): number {
  const nameWords = clean(person.name).split(' ').filter(Boolean)
  let hits = 0
  for (const nw of nameWords) {
    const hit = words.some((w) => {
      if (tier === 2) return (nw.length >= 2 && w.startsWith(nw)) || (w.length >= 3 && nw.startsWith(w))
      const a = soundKey(w)
      const b = soundKey(nw)
      return (b.length >= 2 && a.startsWith(b)) || (a.length >= 3 && b.startsWith(a))
    })
    if (hit) hits++
  }
  return hits
}

/** Customers whose name matches the words. Same spelling wins over "sounds alike"; more name words matched wins. */
export function matchCustomers(people: Person[], words: string[]): string[] {
  if (words.length === 0) return []
  for (const tier of [2, 1] as const) {
    const scored = people.map((p) => ({ id: p.id, score: scoreName(p, words, tier) })).filter((x) => x.score > 0)
    if (scored.length) {
      const best = Math.max(...scored.map((x) => x.score))
      return [...new Set(scored.filter((x) => x.score === best).map((x) => x.id))] // one customer may be listed under several spellings
    }
  }
  return []
}

// ---------- the parser ----------
export function parseCommand(text: string, people: Person[]): LiteResult {
  const tokens = clean(text).split(' ').filter(Boolean)
  const numbers = tokens.filter((t) => /^\d+(\.\d+)?$/.test(t))
  const words = tokens.filter((t) => !/^\d/.test(t))

  const isUdhaar = hasWord(words, UDHAAR)
  const isPayment = !isUdhaar && hasWord(words, PAYMENT)
  const isBalance = hasWord(words, BALANCE)

  // Name words = everything that is not a command word, filler or number.
  const nameWords = words.filter((w) => !FILLER.has(w) && !isWord(w, [...UDHAAR, ...PAYMENT, ...BALANCE, ...UPI]))
  // Keep the shopkeeper's own spelling for "Add new customer".
  const original = toAsciiDigits(text.normalize('NFC')).replace(/[‌‍]/g, '').split(/[\s₹?!,.।:;]+/).filter(Boolean)
  const name = original.filter((w) => nameWords.includes(clean(w))).join(' ')

  let intent: LiteIntent
  if (isUdhaar || isPayment) {
    if (numbers.length !== 1) return { kind: 'unclear' } // need exactly one amount
    const amount = Number(numbers[0])
    if (!Number.isInteger(amount) || amount < 1 || amount > 9_999_999) return { kind: 'unclear' }
    intent = isUdhaar ? { type: 'udhaar', amount } : { type: 'payment', amount, mode: hasWord(words, UPI) ? 'upi' : 'cash' }
  } else if (isBalance && numbers.length === 0) {
    intent = { type: 'balance' }
  } else {
    return { kind: 'unclear' }
  }
  if (nameWords.length === 0) return { kind: 'unclear' } // no name given

  return { kind: 'ok', intent, customerIds: matchCustomers(people, nameWords), name }
}

/** The same action shape the online Chotu returns, so the same confirm card is used. */
export function liteAction(intent: LiteIntent, customerId: string): ChotuAction {
  if (intent.type === 'balance') return { type: 'get_balance', customer_id: customerId }
  if (intent.type === 'udhaar') return { type: 'add_udhaar', customer_id: customerId, amount: intent.amount }
  return { type: 'add_payment', customer_id: customerId, amount: intent.amount, mode: intent.mode }
}
