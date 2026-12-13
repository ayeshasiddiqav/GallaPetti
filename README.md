# Galla Petti

**Every rupee counted. Internet or not.**

An offline-first, multilingual khata (credit ledger) and inventory app for Indian kirana shops, with an AI shop helper called **Chotu**.

Built at **HackIgnite 1.0**, Jain College of Engineering and Technology, Hubballi (12–13 December 2026) for **PS05: Offline-First Merchant Credit Ledger & Inventory App**.

---

## The Problem

Neighbourhood shopkeepers track customer credit (*udhaar*) in paper notebooks. Pages get lost, totals go wrong, and collections get delayed. Most digital khata apps stop working when the internet drops, and many are English-only.

PS05 asks for an app that:
- records credit sales, payments and stock changes **with zero internet**, surviving app restarts
- syncs to a backend **without duplicates** and resolves **conflicting offline edits**
- deducts stock during billing with **low-stock alerts**
- generates **payment reminders** and credit/cash-flow summaries
- keeps a **complete audit trail**

## Our Solution

Galla Petti looks and feels like the shop's own wooden cash box. Open it, pick your language, search a customer's name, and see what they owe. Add udhaar or a payment in one tap. Everything is saved on the device first and synced safely when the internet returns.

## Features

- **Offline-first PWA:** works with no internet; data is stored on the device in IndexedDB
- **Kannada, Hindi and English:** every screen, button and message
- **Search-first home:** type a name and see the due amount instantly
- **New customers with old dues:** opening balance recorded as an entry
- **Udhaar, payments and stock:** amount-only or itemised udhaar with automatic stock deduction, oversell blocking, low-stock alerts, advance payments
- **Name transliteration:** customer names shown in Kannada and Hindi script
- **Chotu, the AI shop helper:** speak or type in Kannada, Hindi or English to check balances or add entries; every action needs the shopkeeper's confirmation
- **Chotu Lite:** an offline, rule-based fallback for common typed commands
- **SMS reminders:** sent through Twilio; queued while offline and sent automatically on reconnect; fallback via the phone's SMS app or WhatsApp; simulated UPI payment link
- **Idempotent sync:** every action carries a unique transaction ID, so duplicate packets are ignored
- **Conflict resolution:** field-level merge, latest edit wins, every conflict logged
- **Audit history:** every sale, payment, stock change, edit, sync and conflict, with time, device and before/after values
- **Testing tools:** duplicate-packet replay and conflict simulation (Settings → Testing)

## How It Works

```
 Shopkeeper action
        |
 [ App: IndexedDB (Dexie) ]  <- saved instantly, offline
        |
 [ Sync queue ]              <- waits for internet
        |  online
 [ POST /sync/push ]  -> server checks txn_id
        |-- new  -> saved (gets server_seq)
        '-- seen -> ignored (idempotent)
        |
 [ GET /sync/pull ]   -> new entries from other devices, in server order
        |
 Every device ends up identical
```

- Balances and stock are **never stored as the only truth.** They are always computed from immutable entries (append-only ledger).
- Edits to customer details use version numbers; on a clash, the latest edit wins and both values are logged.

## Tech Stack

| Layer | Technology |
|---|---|
| App | React, TypeScript, Vite, PWA (vite-plugin-pwa) |
| Styling & motion | Tailwind CSS, Framer Motion |
| On-device database | IndexedDB via Dexie |
| Languages | react-i18next (en, kn, hi) |
| Server | Node.js, Express |
| Server database | SQLite (better-sqlite3) |
| AI | Google Gemini API (Chotu, voice understanding, transliteration) |
| SMS | Twilio |
| Icons | Lucide React |

## Run Locally

**Requirements:** Node.js 18+ and npm.

1. Clone the repo:
   ```
   git clone https://github.com/ayeshasiddiqav/GallaPetti.git
   cd GallaPetti
   ```
2. Server:
   ```
   cd server
   npm install
   ```
   Copy `.env.example` to `.env` and fill in your own keys (Gemini API key, Twilio credentials, API key). Then:
   ```
   npm run dev
   ```
3. App (new terminal):
   ```
   cd app
   npm install
   npm run dev
   ```
4. Open `http://localhost:5173`.

> Never commit `.env`. Only `.env.example` (without values) is in the repo.

## Team

| Name | Role | GitHub |
|---|---|---|
| Ayesha Siddiqa V | Team Lead, Full-Stack Development | [@ayeshasiddiqav](https://github.com/ayeshasiddiqav) |
| Sagar | Pitch, Presentation & Testing | [@codersagu](https://github.com/codersagu) |
| Supreeth K | Sample Data, Testing & Sync Validation | [@supreethk-2408](https://github.com/supreethk-2408) |

## Tools & Acknowledgements

- React, Vite, TypeScript, Tailwind CSS, Framer Motion, Dexie, react-i18next, Lucide React
- Node.js, Express, better-sqlite3
- Google Gemini API
- Twilio
- AI-assisted development using Claude (Anthropic); architecture and design decisions by our team

---

*Made for HackIgnite 1.0, JCET Hubballi.*
