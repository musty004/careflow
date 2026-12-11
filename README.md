# CareFlow
**Less waiting. Better care.** Smart clinic queue for everyone.

> No smartphone. No constant internet. No unnecessary waiting.

CareFlow helps patients know when to arrive and helps clinics manage queues fairly, even with unreliable internet. Built for **Zura Hack: Beta Edition**.

![Landing page](docs/screenshots/landing.png)

**This is a prototype with fictional demo data.** It is a queue-management tool, not an electronic medical record, and it does **not** diagnose anyone. Clinic staff remain responsible for every clinical decision.

## Problem
In many community clinics, patients arrive at dawn and wait most of the day because nobody can tell them when they will be seen. People without smartphones or data plans cannot check anything remotely, and clinic software that needs constant internet fails when the connection drops.

## Solution
- Patients join a queue on the web, or with a short text-menu flow for basic phones, and get a ticket with a position and an **estimated** wait, plus a suggested arrival time.
- Clinic staff see one simple list, call the next patient, and complete, skip or mark patients absent.
- **Staff-assisted priority guidance** orders the queue transparently (urgent, pregnant, child, elderly, disability, standard). Staff can override any decision, and every change needs a reason and is logged.
- The clinic dashboard **keeps working offline** and syncs when the connection returns.

## Target users
Patients (possibly with basic phones and limited internet), clinic staff (not necessarily technical), and clinic administrators (who want waiting-time and volume numbers).

## Features
| Area | What it does |
|---|---|
| Landing | Problem, solution, impact cards, how-it-works picture, quick entry to every demo |
| Patient queue | Clinic and service choice with live estimates, validation, priority group, urgent-care notice, ticket with position, estimate, arrival time, progress timeline, **Check status**, find ticket by phone |
| Clinic dashboard | Now-serving board, stats, **Call next patient**, service/priority filters, search, queue table (cards on mobile), walk-in registration, staff-on-duty control, activity feed, offline/sync status |
| Patient drawer | Details, staff actions, confirmations for skip/absent, priority change with required reason and queue-position preview, audit history, privacy note |
| Offline-first | Every change saved on the device first; "Saved on this device. Waiting to sync."; automatic sync and "All changes synced" |
| SMS/USSD simulator | Phone-like panel: dial, join, check position, SMS confirmation, approaching-turn and your-turn texts. Clearly labelled **Demo SMS/USSD Simulator** |
| Analytics | Served today, average wait, peak hour, completed vs waiting, service distribution, waiting-over-time chart (with table view) |
| Operations assistant | Rule-based, local-data-only Q&A that shows how each answer was calculated and refuses medical questions |
| Help | What it does and does not do, offline sync, how to connect real SMS later |
| Demo tools | Simulate offline per tab, reset demo data |

![Dashboard](docs/screenshots/dashboard.png)

More screenshots are in `docs/screenshots/` (join form, analytics, SMS/USSD simulator, mobile dashboard).

## Tech stack
- **React 19**, **Vite 8**, JavaScript, hand-written CSS (no UI framework)
- **React Router** (hash routing, works on any static host)
- **IndexedDB** for on-device storage (localStorage and memory fallbacks)
- **vite-plugin-pwa** (Workbox) so the app shell loads offline and can be installed
- **FastAPI + SQLite** optional sync server (`server/`)
- **Vitest** + fake-indexeddb, **pytest**, **Playwright**, **axe-core** for tests
- Self-hosted fonts via Fontsource: Schibsted Grotesk, Atkinson Hyperlegible, Big Shoulders Display

## Local setup
Requires Node 20+ (Python 3.10+ only for the optional server).
```bash
npm install
npm run dev          # http://localhost:5173
# or a production build:
npm run build && npm run preview   # http://localhost:4173
```
No environment variables, accounts, API keys or paid services are needed. Open the app and it seeds three demo clinics automatically.

### Optional: real multi-device sync with the Python server
```bash
pip install -r server/requirements.txt
npm run api                              # FastAPI on :8000
# open the app once with the server address, e.g. on a phone or second laptop:
#   http://<laptop-ip>:5173/?api=http://<laptop-ip>:8000
```
`?api=off` switches back to the in-browser demo cloud. API docs: `http://localhost:8000/docs`.

## Demo instructions
1. Open the app. Use **Demo tools > Reset demo data** before judging.
2. Follow `docs/DEMO_SCRIPT.md` (about 2 minutes).
3. Offline: **Demo tools > Simulate offline on this tab**, or your browser's offline mode (DevTools > Network > Offline). Add a walk-in, call a patient, turn the connection back on, and watch "All changes synced".
4. With the default demo cloud, a patient tab and a clinic dashboard tab **in the same browser** talk to each other. For separate devices, run the server.

## Offline architecture
- **Operations, not rows.** Every action (join, call, complete, priority change...) is an immutable *operation* with a time-ordered id. The queue state is a pure function of the operation list (`src/lib/queue.js`).
- **Device first.** Each operation is written to IndexedDB before the UI updates. If saving fails, the UI says so and the change is not recorded. No fake success.
- **Sync = merge.** When online, the store pulls operations it has not seen, pushes pending ones (idempotent by id), and rebuilds state. The same operations in any order give the same state on every device.
- **Conflicts are visible.** If two devices act on the same patient (for example both call them, or one completes then another skips), the impossible update is not applied and the activity feed and a toast say so.
- **Clinic offline, SMS still works.** The SMS/USSD simulator talks to the shared cloud through a gateway, like a real telecom gateway would. Patients can join by text while the clinic dashboard is offline and appear on reconnect.
- **Cloud adapters.** `LocalCloud` (shared in-browser store) is the default so the demo works anywhere. `HttpCloud` talks to `server/main.py`. A third adapter for a hosted database would implement the same 4 methods (`src/lib/cloud.js`).

Known limits: ticket numbers are assigned when operations are merged, so a ticket created offline can get a different number than first shown if another device registered patients at the same time; clocks on devices are trusted for ordering.

## Queue logic (deterministic and explainable)
Priority order: urgent concern, pregnant, child, elderly, person with disability, standard. First come, first served inside a group. **Fairness step:** after 60 minutes of waiting, a patient moves up one group (never into urgent). **Estimate** = patients ahead x average visit time for the service / staff on duty, rounded to 5 minutes, always labelled as an estimate. All numbers are in `src/lib/config.js`. A patient's own "urgent" choice is flagged "Needs review" until staff confirm or change it.

## Privacy and safety
Only a first name or nickname, a phone number and queue details are stored. Staff screens show the last 4 phone digits. No diagnoses, medications, ID numbers or bank details. Urgent-care notice on the join form. No medical chatbot. Demo environment label on every page.

## AI usage disclosure
- **Built with AI assistance:** the code, design, tests and documents in this repository were generated and iterated by Claude (Anthropic) working as an autonomous coding agent, directed by the team. The team reviewed the output.
- **In the product:** the "Operations assistant" is a small **rule-based** program, not a language model. It reads local queue data and shows how it worked out each answer. No data leaves the device and no AI API is called.

## Open-source libraries and credits
React, React DOM, React Router, Vite, @vitejs/plugin-react, vite-plugin-pwa (Workbox), Vitest, fake-indexeddb, Playwright, axe-core, sharp (icon generation), FastAPI, Uvicorn, pytest, httpx. Fonts: Schibsted Grotesk, Atkinson Hyperlegible (Braille Institute) and Big Shoulders Display via Fontsource (SIL Open Font License). All icons and illustrations are original inline SVG.

## Testing
```bash
npm test                 # 35 unit tests: queue engine, offline store, USSD, assistant
npm run test:api         # 3 API tests
# with `npm run build && npm run preview` running:
CHROME=/path/to/chrome npm run e2e     # 64 browser checks: full demo story, offline, mobile/tablet, keyboard
CHROME=/path/to/chrome npm run a11y    # axe-core WCAG 2 A/AA scan of every page
# with the server also running:
CHROME=/path/to/chrome npm run e2e:server   # two separate devices syncing
```
`CHROME` is optional if Playwright's browsers are installed (`npx playwright install chromium`).

## Limitations
- Not tested in a real clinic. No impact numbers are claimed; the product states goals only.
- The SMS/USSD flow is a simulator. Real USSD needs an operator short code and an adapter.
- No staff login or role permissions yet (the demo is open).
- The default demo cloud only links tabs in one browser. Use the server for multiple devices.
- Wait estimates use simple averages and are not learned from history.
- Offline *first load* needs one earlier online visit (the app shell is cached after that).

## Future roadmap
Staff accounts and roles; real SMS/USSD adapter (aggregator integration); estimates learned from each clinic's own history; multi-language and voice prompts; multi-clinic admin view; pilot with one clinic to measure waiting time honestly.

## Project layout
```
src/lib/        queue engine, sync store, cloud adapters, USSD, assistant, seed data
src/pages/      landing, join, ticket, dashboard, analytics, simulator, help
src/components/ shared UI (ticket, drawer, dialogs, badges, layout)
src/tests/      unit tests
server/         optional FastAPI + SQLite sync server and tests
e2e/            Playwright browser tests (demo story, accessibility, two devices)
docs/           demo script, write-up, X post, judge Q&A, launch checklist, screenshots
```
