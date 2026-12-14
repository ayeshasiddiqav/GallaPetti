# Galla Petti

**Every rupee counted. Internet or not.**

An offline-first, multilingual credit ledger (*khata*) and inventory app for Indian kirana shops, with an AI shop assistant called **Chotu**.

> 🏆 **Winner, 1st place** at HackIgnite 1.0, a 24-hour national-level hackathon at Jain College of Engineering and Technology, Hubballi (December 2026).

**Live app:** [galla-petti-pi.vercel.app](https://galla-petti-pi.vercel.app)

![React](https://img.shields.io/badge/React-UI-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-build-646CFF?logo=vite&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-offline--first-5A0FC8?logo=pwa&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-styling-06B6D4?logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-server-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-API-000000?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-database-003B57?logo=sqlite&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Google_Gemini-AI-8E75B2?logo=googlegemini&logoColor=white)
![Twilio](https://img.shields.io/badge/Twilio-SMS-F22F46?logo=twilio&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-frontend-000000?logo=vercel&logoColor=white)
![Render](https://img.shields.io/badge/Render-backend-46E3B7?logo=render&logoColor=black)

---

## The Problem

Neighbourhood shopkeepers track customer credit (*udhaar*) in paper notebooks. Pages get lost, totals go wrong and collections get delayed. Many digital ledgers stop working when the internet drops, and most are built for English readers.

Galla Petti solves the problem statement's core requirements:

- Record credit sales, payments and stock changes **with zero internet**, surviving app restarts
- Sync to the backend **without duplicates** and resolve **conflicting offline edits**
- Deduct stock during billing, with **low-stock alerts**
- Send **payment reminders** and show daily credit and cash summaries
- Keep a **complete audit trail** of every change

## Features

- **Offline-first PWA** that installs from a link and opens without internet
- **Kannada, Hindi and English** across every screen
- **Search-first home**: type a customer's name and see what they owe instantly
- **Customers with opening dues**, recorded as a ledger entry
- **Udhaar, payments and stock**: itemised or amount-only udhaar, automatic stock deduction, oversell blocking, advance payments, low-stock alerts
- **Name transliteration**: customer names shown in Kannada and Hindi script
- **Chotu, the AI shop assistant**: speak or type in Kannada, Hindi or English to check balances or add entries; nothing is saved until the shopkeeper confirms
- **Chotu Lite**: an offline, rule-based fallback for common typed commands
- **SMS reminders** through Twilio, queued while offline and sent automatically on reconnect, with SMS-app and WhatsApp fallbacks and a simulated UPI payment link
- **Idempotent sync**: every entry carries a unique transaction ID, so repeated packets are ignored
- **Conflict resolution**: field-level merge, latest edit wins, every conflict logged
- **Audit history**: every sale, payment, stock change, edit, sync and conflict, with time, device and before/after values
- **Testing tools** in Settings for duplicate-packet replay and conflict simulation

## Architecture

```mermaid
flowchart TD
    A[Shopkeeper: search, udhaar, payment, voice] --> B[Galla Petti PWA<br/>React + TypeScript on Vercel]
    B --> C[(IndexedDB via Dexie<br/>on-device, offline)]
    C --> D[Sync Queue]
    D -->|online, via /api| E[Node.js + Express on Render]
    E --> F{txn_id seen before?}
    F -->|No| G[(SQLite<br/>saved with server_seq)]
    F -->|Yes| H[Ignored: idempotent]
    G -->|GET /sync/pull| B
    E --> I[Google Gemini<br/>Chotu + transliteration]
    E --> J[Twilio<br/>SMS reminders]
```

- **Append-only ledger:** sales, payments and stock changes are never overwritten. Balances and stock are always computed from entries.
- **Deterministic sync:** devices push queued entries, then pull new entries in server order, so every device ends up identical.
- **Server-side secrets:** Gemini and Twilio keys live only on the server, never in the app or the repository.

## Tech Stack

| Layer | Technology |
|---|---|
| App | React, TypeScript, Vite, PWA (vite-plugin-pwa) |
| Styling and motion | Tailwind CSS, Framer Motion |
| On-device database | IndexedDB via Dexie |
| Languages | react-i18next (en, kn, hi) |
| Server | Node.js, Express |
| Server database | SQLite (better-sqlite3) |
| AI | Google Gemini API |
| SMS | Twilio |
| Hosting | Vercel (app), Render (server) |

## Run Locally

**Requirements:** Node.js 20+ and npm.

1. Clone the repository:
   ```bash
   git clone https://github.com/ayeshasiddiqav/GallaPetti.git
   cd GallaPetti
   ```
2. Start the server:
   ```bash
   cd server
   npm install
   npm start
   ```
   Copy `server/.env.example` to `server/.env` and add your own keys first.
3. Start the app in a new terminal:
   ```bash
   cd app
   npm install
   npm run dev
   ```
   Copy `app/.env.example` to `app/.env.local` and fill in the values first.
4. Open `http://localhost:5173`.

> `.env` files are never committed. Only the `.env.example` templates are in the repository.

## In Development

GST billing with printable tax invoices (CGST/SGST breakup, invoice numbers, print and PDF) is being built on the `feature/gst-invoicing` branch and is not yet part of the live app.

## Roadmap

- Per-item GST rates with HSN codes
- Cloud database and per-shop login
- Multi-counter sync within one shop
- PIN lock and encrypted backups
- Real UPI collection and custom SMS templates

## Team

| Name | Role | GitHub |
|---|---|---|
| Ayesha Siddiqa V | Team Lead, Full-Stack Development | [@ayeshasiddiqav](https://github.com/ayeshasiddiqav) |
| Sagar | Pitch, Presentation and Testing | [@codersagu](https://github.com/codersagu) |
| Supreeth K | Sample Data, Testing and Sync Validation | [@supreethk-2408](https://github.com/supreethk-2408) |

## Acknowledgements

- React, Vite, TypeScript, Tailwind CSS, Framer Motion, Dexie, react-i18next, Lucide React
- Node.js, Express, better-sqlite3
- Google Gemini API, Twilio
- AI-assisted development using Claude (Anthropic); architecture and design decisions by the team
