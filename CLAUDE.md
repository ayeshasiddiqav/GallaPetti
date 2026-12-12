# CLAUDE.md — Galla Petti (HackIgnite 1.0, PS05)

## 0. Who I am
- Beginner developer in a 24-hour hackathon (Dec 12–13, 2026). I must understand and explain every file to judges.
- Talk to me in simple English. Short answers. No filler.

## 1. Golden rules (never break)
1. **No hallucination.** Never invent packages, versions, APIs, functions, file contents or facts. If unsure, say "I'm not sure", then check (read the file, run the command, check the installed version in package.json). Never say something works without running it.
2. **Only real, well-known packages.** Install with npm and confirm the install succeeded before importing.
3. **Git: I do it myself.** Never run `git commit`, `git push`, `git reset`, `git rebase` or anything that changes history. Never add "Co-Authored-By", "Generated with Claude" or any AI credit to commits, code comments or package.json.
4. **Never delete or overwrite my files without asking.**
5. **No secrets in code.** Keys only in `.env` files, which must be in `.gitignore`. Provide `.env.example` with empty values.
6. **Everything must run.** After each change, run the build/dev server and fix every error before saying "done".
7. **Mock data must be labelled** as mock in code and in your reply.
8. **Plan first** for any big task: max 6 bullets, then wait for my OK.

## 2. Reply format after every task
- **Done:** what you built (1–3 lines)
- **Files:** each file created/changed + one line on what it does
- **How to see it:** exact command + what to click
- **Known gaps:** anything unfinished or mocked

## 3. The problem (PS05)
Offline-first merchant credit ledger (khata) + inventory app for kirana shops with bad internet.
Must-haves:
1. **Offline persistence:** customers, credit sales, payments, running balances, stock changes saved locally in an embedded database. Zero network dependency. Survives app restart.
2. **Deterministic sync + idempotency:** offline actions queued with unique IDs + timestamps; auto-sync on reconnect; no duplicates; conflicting offline edits resolved cleanly.
3. **Inventory-linked billing:** selling items deducts stock; configurable low-stock alerts.
4. **Reminders + summaries:** editable, itemised payment reminder drafts; daily and monthly credit/cashflow summaries.
5. **Audit trail:** every sale, payment, stock change, edit, sync event and conflict resolution recorded with timestamp and before/after values, viewable offline and after sync.
Optional: Kannada/Hindi voice entry; simulated UPI deep link inside reminders.
Judges' demo: airplane mode → record sales/payments → restart app offline → reconnect and sync → replay duplicate packet safely → resolve conflicting balance update. Plus unseen tests.
Marks: offline+restart 20%, sync/idempotency/conflicts 25%, ledger+inventory integrity 20%, audit trail 15%, usability 10%, data privacy 10%. **Correctness is 90% — never break it for looks.**

## 4. Core design (how data works)
- **Append-only ledger.** Sales, payments and stock changes are never overwritten. Each is a new entry.
- **Balances and stock are computed** from entries (customer balance = credit sales − payments; stock = stock_in − sold ± adjustments). Never stored as the only truth.
- Every entry/mutation has: `txn_id` (UUID v4), `device_id`, `created_at` (client time), and after sync a `server_seq` (server order number).
- **Local tables (Dexie/IndexedDB):** `customers`, `products`, `entries`, `sync_queue`, `audit_log`, `meta` (device_id, last_pulled_seq, settings).
- **Editable records** (customer details, product price/threshold) carry `version`, `updated_at`, `updated_by`.
- **Sync push:** send queued mutations in order. Server inserts entries with `txn_id` as a UNIQUE key → a repeated `txn_id` is ignored and reported as "duplicate" (idempotent). Client marks it synced either way.
- **Edit conflicts:** if the edit's base version ≠ server version → merge field by field: different fields both kept; same field → later `updated_at` wins, tie-break by `device_id`. Every conflict written to the audit log with both values and the winner.
- **Payments from two phones for the same customer:** both kept (entries never clash), balance correct.
- **Oversell across two offline phones:** never hide it — mark a stock conflict, show an alert, log it.
- **Sync pull:** fetch everything after `last_pulled_seq`; apply in `server_seq` order → every device ends identical (deterministic).
- Sync is safe to retry: a failed halfway sync, re-run, gives no duplicates.

## 5. Features to build (in this order)
**Users:** Indian kirana owners who may not read English. The app must be VERY simple: few screens, big buttons, their own language.
1. UI shell: landing galla petti box + latch (opens in ≤ 1 s) → plain inside screens. Language picker (English / ಕನ್ನಡ / हिंदी) on first open, saved in `meta`.
2. **Start empty.** No auto-seed on phone or server. Sample data only via Settings > Testing > "Load demo data" (with confirm); "Reset all data" (with confirm) wipes phone + server.
3. **Home** (first screen after opening, no scrolling needed for the top part): top bar (shop name, language switch, sync dot green/orange/grey, settings icon); BIG autofocus search (name or phone, any script); big "+ New customer"; "Today" line (udhaar given · received); customers with due, highest first.
4. **New customer** (bottom sheet): name (required), phone (optional, 10 digits), old due (optional → `opening_balance` entry, append-only, counts in balance). Immediately searchable.
5. **Customer screen:** name + phone, HUGE due (red owes / green advance / grey zero). 3 big buttons:
   - "Udhaar": tabs "Amount only" (amount + note) and "With items" (pick stock items + qty, total auto, deducts stock, blocks if not enough).
   - "Payment received": amount > 0 + Cash/UPI. If more than due → confirm "Save extra ₹X as advance?".
   - "SMS reminder": editable message in the chosen language (name, shop, due, last items, polite request, SIMULATED `upi://pay` link). `sms:` link (Android `?body=`, iOS `&body=`), WhatsApp (`wa.me`), Copy. Logs `reminder_sent`. No phone → ask to add one.
   - Simple history (date, +/− amount, items/note), newest first. Edit name/phone (version-based, logged).
6. **Stock:** item name, big qty left, small Low badge. "+ Add item" (name, price, qty, low alert level). "+ Add stock" per item.
7. **Navigation:** bottom tabs on phone (Home, Stock, Chotu = "coming soon", Settings); same as a side bar on laptop.
8. **Settings:** shop name, language, sync now, History (audit log, filter by type, before → after). **Testing:** Load demo data, Reset all data, Judge Mode (simulate offline, replay last packet, simulate second phone edit, live sync log, server record count).
9. **Sync + audit (unchanged rules, see §4):** every action = entry (or record change) + sync_queue row + audit_log row. Idempotent push by txn_id/mutation_id, ordered pull by server_seq, field-level conflict merge.
10. Later: summaries (daily/monthly), PIN lock + privacy (masked phones in lists, export, wipe), Chotu (voice entry, Kannada/Hindi).

## 6. Tech stack
- App: installable **PWA** — Vite + React + TypeScript in `app/`
- Offline: vite-plugin-pwa (service worker caches app shell) + Dexie (IndexedDB)
- Styling/animation: Tailwind CSS + Framer Motion
- Charts: Recharts. Icons: Lucide React
- Online detection: `navigator.onLine` + online/offline events + a real ping to the server
- Server: Node.js + Express in `server/`; database: Supabase Postgres (keys only in `server/.env`)
- Deploy: app on Vercel (HTTPS needed for install + offline)
- Folders: `app/src/{components,screens,db,sync,lib}`, `server/`, `docs/` (sample data, test cases)

## 7. Brand & UI
**Two looks:** the landing box keeps the royal heritage style (rosewood galla petti with brass, poster title, faint sunburst). **Inside the app is clean and plain** so shopkeepers can read it.

**Landing screen (unchanged style)**
- Centred closed rosewood galla petti: wood grain, brass edges, corner plates, brass latch. CSS/SVG, crafted, not cartoonish.
- Title **"Galla Petti"** (Rakkas poster style: haldi fill, ink outline, ink + kumkum stacked shadow); tagline "Open your galla" (translated).
- Aubergine background, very faint slow sunburst (opacity 0.03–0.05) + paper grain.
- Tap latch → latch flips → lid opens in 3D → zoom → inside screens. **≤ 1 s total.** Skip button. Respect prefers-reduced-motion.

**Inside screens (plain)**
- Cream background (`parchment`), cards `cream`, dark `ink` text. Base font 17–18px. Buttons ≥ 48px tall. Lots of spacing.
- Brand colours only as accents: rosewood header bar with brass edge, brass highlights, **kumkum = due / main action**, **peacock = paid / received**, marigold = low stock / pending.
- No heavy wood textures or decorations inside. No clutter: show only what the shopkeeper needs.
- Forms open as bottom sheets on phone (centred box on laptop). Toasts are dark paper slips.
- Sync dot: green synced, orange pending/syncing, grey offline, red error.

**Languages**
- react-i18next with `app/src/i18n/en.json`, `kn.json`, `hi.json`. **Every visible string uses `t()`** (no hard-coded text). All three files have the same keys (tested).
- Customer and item names stay exactly as typed. ₹ in Indian format (₹1,25,000), tabular numbers.
- Stored audit-log summaries and the Judge Mode sync log are technical records and stay in English.

**Typography (self-hosted @fontsource, works offline)**
- Display (landing title only): Rakkas. Headings: Rozha One. Body/UI: Hanken Grotesk.
- Kannada: Noto Sans Kannada. Hindi: Noto Sans Devanagari (Rozha One also has Devanagari).

**Colours**
| Token | Hex | Use |
|---|---|---|
| aubergine-950 | #240816 | Page background |
| aubergine-800 | #4A0E2E | Panels, deep shadows |
| rosewood-900 | #2E140D | Darkest wood |
| rosewood-700 | #5A2318 | Main wood |
| rosewood-500 | #8A3324 | Wood highlights, compartment walls |
| kumkum | #9B0020 | Primary buttons, money owed |
| haldi | #F2B705 | Display title fill, key highlights |
| brass | #C28840 | Brass edges, latch, knobs, borders |
| brass-light | #E8C77A | Brass shine, focus rings |
| marigold | #F28C28 | Accent, pending sync, alerts |
| copper | #D36228 | Secondary accent, charts |
| parchment | #F5E9D3 | Inside page background |
| cream | #FFFAF1 | Cards, inputs on the inside screens |
| parchment-dark | #E6D3B1 | Ledger lines, dividers |
| ink | #1B1A2E | Text on parchment, outlines |
| peacock | #0E5C46 | Success, synced, payments received |
| jade | #7BBFA0 | Online indicator |

Status: synced = peacock/jade, pending = marigold, offline = grey/brass, error/conflict = kumkum.

**Don'ts:** no purple/blue tech gradients, no glassmorphism, no emoji as icons, no default system fonts, no neon, nothing that looks like a generic AI template, no English-only text inside the app.

## 8. Code style
- Small readable components, one per file. Clear names. Short comments in simple English explaining *why*.
- Keep logic (db, sync) separate from UI so it can be tested and explained.
- Write simple tests for sync and balance math (duplicate, conflict, retry, oversell).

## 9. README (keep updated)
Project name, problem statement, solution, features, architecture (how sync works), tech stack, how to run, live link, test scenarios, and a **"Tools & Acknowledgements"** section listing every library, API, dataset and AI tool used (HackIgnite rules 3.2 and 4.3 require disclosure). Everything is built fresh during the 24 hours.
