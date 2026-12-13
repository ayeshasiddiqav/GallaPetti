# Galla Petti

**Every rupee counted. Internet or not.**

An offline-first khata (credit ledger) and stock app for kirana shops with bad internet. Built for **HackIgnite 1.0, Problem Statement PS05**.

---

## Problem statement (PS05)

Small kirana shops sell on credit ("udhaar") every day and write it in a notebook. Apps that replace the notebook usually stop working when the internet drops, which is exactly when a shop needs them.

PS05 asks for an **offline-first merchant credit ledger and inventory app** where:

1. Customers, credit sales, payments, running balances and stock changes are saved **locally** and survive an app restart, with zero network dependency.
2. Offline actions are queued with unique IDs and timestamps, **sync automatically** when the network returns, never create duplicates, and resolve conflicting edits cleanly.
3. Selling items **deducts stock**, with configurable low-stock alerts.
4. Payment **reminder drafts** are editable and itemised.
5. Every sale, payment, stock change, edit, sync event and conflict resolution is in an **audit trail** with timestamp and before/after values, viewable offline and after sync.

## Our solution

Galla Petti is an installable web app (PWA) that keeps the whole shop in the phone's own database. A small server only keeps shops in step with each other; the app never needs it to do its work.

- The ledger is **append-only**: a sale, a payment or a stock change is never overwritten, it is a new entry.
- Balances and stock are **calculated from the entries** (customer due = udhaar given − payments received), so they can never drift out of step with the history.
- Every change gets a unique `txn_id`, the `device_id` and a time. The server stores each `txn_id` once, so sending the same packet again is safe.
- The app is made for shopkeepers who may not read English: few screens, big buttons, and three languages.

## Features

- **Offline-first PWA.** Works in airplane mode, survives restarts, installable on a phone. Data lives in IndexedDB (Dexie); the service worker caches the app itself.
- **Multilingual: English, ಕನ್ನಡ, हिंदी.** Every screen, message and number format follows the chosen language. Customer and item names stay exactly as typed.
- **Search-first khata.** Home opens with a big search box (name or phone, in any script) and the customers who owe the most.
- **Udhaar, payments and stock.**
  - Udhaar as an amount only, or with items picked from stock (total is automatic, stock goes down, blocked if there is not enough).
  - Payments by cash or UPI, with a confirm if the customer pays more than they owe (saved as advance).
  - Stock list with a low-stock badge and a configurable alert level per item.
- **Idempotent sync with conflict resolution.**
  - Queue → push in order → server ignores a repeated `txn_id` and reports "duplicate" → pull everything after the last `server_seq`.
  - Edit conflicts merge field by field: different fields are both kept; for the same field the later edit wins, ties broken by `device_id`.
  - Two phones selling the same stock offline: the oversell is shown and logged, never hidden.
  - A sync that stops halfway can be run again with no duplicates.
- **Audit history.** Every sale, payment, stock change, edit, sync event and conflict, with time and before → after values. Filter by type; works offline and after sync.
- **Chotu, the AI voice assistant.** Speak or type ("Ramesh ka balance", "add 200 udhaar to Sunita") in English, Kannada or Hindi. Chotu understands the request using Google Gemini and shows a card you confirm before anything is saved.
- **Chotu Lite (offline).** When there is no internet or the AI is unavailable, a built-in rule-based parser handles the common requests (balances, udhaar, payments, reminders) on the phone.
- **Name transliteration.** A customer or item typed in one script is also stored in Kannada and Hindi letters, so search and display work in the shopkeeper's language.
- **Twilio SMS reminders with an offline queue.** An editable, itemised reminder in the chosen language (real shop name, due amount, last purchase date, last items, simulated UPI link). Send it from the shop's server through Twilio. With no internet the reminder waits in the queue and goes out on reconnect, exactly once. Fallbacks: open the phone's SMS app, WhatsApp, or copy.
- **Judge Mode (Settings > Testing).** Simulate offline, replay the last packet, simulate a second phone's edit, see the live sync log and the server record count. Also "Load demo data" and "Reset all data".

## Architecture

```
 PHONE / BROWSER (works with no network)              SERVER (Node.js + Express)
┌────────────────────────────────────────┐          ┌──────────────────────────────────┐
│  React screens (Home, Customer, Stock, │          │  POST /sync/push   idempotent by │
│  Chotu, Settings, History, Judge Mode) │          │                    txn_id /      │
│                 │                      │          │                    mutation_id   │
│        db/actions (every change)       │          │  GET  /sync/pull   after         │
│          │            │                │          │                    server_seq    │
│          ▼            ▼                │          │  POST /chotu       Gemini        │
│   ┌──────────┐  ┌────────────┐         │  push    │  POST /transliterate  Gemini     │
│   │ entries  │  │ sync_queue │─────────┼─────────▶│  POST /sms/send    Twilio        │
│   │customers │  └────────────┘         │          │  GET  /health, /stats, /audit    │
│   │ products │  ┌────────────┐         │  pull    │                                  │
│   │audit_log │◀─│ pull apply │◀────────┼──────────│  SQLite (better-sqlite3)         │
│   │  meta    │  │ in seq order│        │          │  entries · customers · products  │
│   └──────────┘  └────────────┘         │          │  applied_mutations · audit_log   │
│   IndexedDB (Dexie)                    │          │  sms_log · seq_counter           │
│                                        │          └──────────────────────────────────┘
│  Service worker (vite-plugin-pwa)      │
│  caches the app shell                  │
└────────────────────────────────────────┘
```

**How sync works**

1. Each action writes three things in one local transaction: the entry (or record change), a `sync_queue` row and an `audit_log` row.
2. When the app is online (it checks `navigator.onLine` and pings the server), it **pushes** the queue in order. The server records each `txn_id` / `mutation_id` once; a repeat is answered "duplicate" and the phone marks it done anyway.
3. Edits carry the `version` they were based on. If the server has moved on, the server merges field by field and writes the conflict, both values and the winner to the audit log.
4. The phone then **pulls** everything after its `last_pulled_seq` and applies it in `server_seq` order, so every device ends with the same data.
5. SMS reminders are queued the same way (`sms_send`), claimed by `txn_id` on the server before Twilio is called, so a retry can never send the same reminder twice.

**Data rules**

- Balance = udhaar + opening balance − payments. Stock = stock in − sold ± adjustments. Both are computed, never stored as the only truth.
- Customer details and item price/alert level are editable records with `version`, `updated_at` and `updated_by`.

## Tech stack

| Part | Technology |
|---|---|
| App | Vite, React 19, TypeScript, installable PWA |
| Offline | Dexie (IndexedDB), vite-plugin-pwa (service worker) |
| UI | Tailwind CSS v4, Framer Motion, Lucide icons |
| Languages | react-i18next (en / kn / hi) |
| Fonts | Self-hosted `@fontsource` (Rakkas, Rozha One, Hanken Grotesk, Noto Sans/Serif Kannada, Noto Sans Devanagari), so they work offline |
| Server | Node.js, Express 5, better-sqlite3 (SQLite) |
| AI | Google Gemini API (`@google/genai`) |
| SMS | Twilio (`twilio` package) |
| Tests | Node's built-in test runner (`node --test`) |

## How to run locally

You need Node.js and npm.

```bash
# 1. Install everything (root, server and app)
npm run setup

# 2. Create the env files (see the key names below), then fill in the values yourself
cp server/.env.example server/.env
cp app/.env.example app/.env.local

# 3. Start the server and the app together
npm run dev
```

Or in two terminals:

```bash
npm run server     # server on http://localhost:4000
npm run app        # app on http://localhost:5173
```

**`server/.env` keys** (see `server/.env.example`; values are never committed):

```
API_KEY=
PORT=
DB_FILE=
GEMINI_API_KEY=
GEMINI_MODEL=
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
TWILIO_TRIAL_TEMPLATE=
```

**`app/.env.local` keys** (see `app/.env.example`):

```
VITE_API_URL=
VITE_API_KEY=
```

`VITE_API_KEY` must match the server's `API_KEY`. Without the Gemini keys, Chotu runs in offline Chotu Lite mode. Without the Twilio keys, SMS sending is off and the phone-SMS / WhatsApp / Copy buttons still work. `TWILIO_TRIAL_TEMPLATE` is only for Twilio trial accounts, which do not accept custom message text.

**Try it on a phone (HTTPS, mic and offline need HTTPS):**

```bash
npm run phone      # builds the app and serves it on port 4173 together with the server
```

Then expose port 4173 with an HTTPS tunnel (for example Cloudflare Tunnel: `cloudflared tunnel --url http://localhost:4173`). The Vite config already allows `.trycloudflare.com`, `.loca.lt` and `.ngrok-free.app` hosts.

**Tests**

```bash
npm test           # server tests + app tests
```

## Test scenarios (the judges' demo)

1. **Start empty**, then Settings > Testing > "Load demo data" (sample data is in `docs/sample-data/`).
2. **Airplane mode:** record udhaar (amount and with items) and payments.
3. **Restart the app offline:** everything is still there.
4. **Reconnect:** the queue syncs by itself; the sync dot turns green.
5. **Replay a duplicate packet** (Judge Mode > "Replay last packet"): the server answers "duplicate", nothing is added twice.
6. **Conflict:** Judge Mode > "Simulate second phone edit", then edit the same customer: field-by-field merge, with the conflict and the winner in History.
7. **Oversell** across two offline phones: shown as a stock conflict and logged.
8. **Reminder:** open a customer > SMS reminder, edit the text, send; try it offline and watch it send on reconnect.

## Known limits

- The UPI link inside reminders is **simulated** (demo UPI id), as allowed by the problem statement.
- Kannada and Hindi texts should be reviewed by a native speaker.
- Not built yet: daily/monthly summary screens, PIN lock and data export.
- Twilio trial accounts can only message verified numbers and cannot send custom text (see `TWILIO_TRIAL_TEMPLATE`).

## Team

- **Sagar**: team lead
- **Ayesha Siddiqa**
- **Supreeth K**

## Tools & Acknowledgements

Everything in this repository was built fresh during HackIgnite 1.0. We list every tool we used.

**AI tools**
- **AI-assisted development using Claude** (Anthropic), via Claude Code, for writing, testing and reviewing code. The team reviewed and understands the code.
- **Google Gemini API** (`@google/genai`): powers the Chotu voice/text assistant and the name transliteration.

**Services**
- **Twilio**: sends SMS reminders from the server.

**App libraries** (`app/`)
- React, React DOM, TypeScript, Vite, `@vitejs/plugin-react`
- Tailwind CSS, `@tailwindcss/vite`
- Framer Motion, Lucide React
- Dexie, `dexie-react-hooks`
- i18next, react-i18next
- vite-plugin-pwa
- Fonts via `@fontsource`: Rakkas, Rozha One, Hanken Grotesk, Noto Sans Kannada, Noto Serif Kannada, Noto Sans Devanagari
- oxlint, `@types/node`, `@types/react`, `@types/react-dom`

**Server libraries** (`server/`)
- Express, cors, dotenv
- better-sqlite3
- `@google/genai`
- `twilio`

**Root tooling**
- concurrently

**Data**
- All sample customers, items and transactions in `docs/sample-data/` are **mock data** made up for the demo. They are not real people or shops.
